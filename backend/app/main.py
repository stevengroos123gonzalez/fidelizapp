import os
import re
import json
import math
import time
import secrets
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from decimal import Decimal
import httpx
from pywebpush import webpush, WebPushException
from fastapi import FastAPI, Depends, HTTPException, Request, UploadFile, File, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session
from sqlalchemy import func as sql_func
from .database import get_db, SessionLocal
from .models import (
    Business,
    AppUser,
    Reward,
    EndCustomer,
    LoyaltyCard,
    PointTransaction,
    AuditLog,
    PushSubscription,
    PushCampaign,
)
from .security import (
    hash_password,
    verify_password,
    create_access_token,
    get_current_user,
    require_roles,
    log_audit,
)

app = FastAPI(title="Loyalty SaaS API - ISO 27001")

origins = ["http://localhost:5173", os.getenv("FRONTEND_URL", "")]
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o for o in origins if o],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Headers de seguridad HTTP (ISO 27001 A.8.20)
@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(self)"
    return response


# Rate limit simple en memoria por IP para Login
_login_attempts_ip: dict[str, list[float]] = defaultdict(list)


def check_ip_rate_limit(ip: str):
    now = time.time()
    _login_attempts_ip[ip] = [t for t in _login_attempts_ip[ip] if now - t < 60]
    if len(_login_attempts_ip[ip]) >= 12:
        raise HTTPException(status_code=429, detail="Demasiadas solicitudes desde esta red. Espera 1 minuto.")
    _login_attempts_ip[ip].append(now)


def validate_strong_password(pwd: str) -> str:
    if len(pwd) < 8:
        raise ValueError("La contraseña debe tener al menos 8 caracteres")
    if not re.search(r"[A-Z]", pwd) or not re.search(r"[a-z]", pwd) or not re.search(r"[0-9]", pwd):
        raise ValueError("Debe incluir al menos una mayúscula, una minúscula y un número")
    return pwd


# --- Helper de Envío Web Push (VAPID) ---
def _dispatch_web_push(
    db: Session,
    subscriptions: list[PushSubscription],
    title: str,
    body: str,
    url: str = "/",
    icon: str | None = None,
) -> tuple[int, int]:
    vapid_private = os.getenv("VAPID_PRIVATE_KEY", "").strip()
    vapid_claims_sub = os.getenv("VAPID_CLAIMS_EMAIL", "mailto:soporte@aegisflowbpm.com").strip()
    if not vapid_private or not subscriptions:
        return 0, 0

    payload_json = json.dumps({
        "title": title,
        "body": body,
        "url": url,
        "icon": icon or "/favicon.png",
    })

    sent = 0
    failed = 0
    stale_ids = []

    for sub in subscriptions:
        sub_info = {
            "endpoint": sub.endpoint,
            "keys": {
                "p256dh": sub.p256dh,
                "auth": sub.auth,
            },
        }
        try:
            webpush(
                subscription_info=sub_info,
                data=payload_json,
                vapid_private_key=vapid_private,
                vapid_claims={"sub": vapid_claims_sub},
                ttl=86400,
            )
            sent += 1
        except WebPushException as ex:
            failed += 1
            status_code = getattr(ex.response, "status_code", None)
            if status_code in (404, 410):
                stale_ids.append(sub.id)
        except Exception:
            failed += 1

    if stale_ids:
        db.query(PushSubscription).filter(PushSubscription.id.in_(stale_ids)).delete(synchronize_session=False)
        db.commit()

    return sent, failed


def _bg_notify_customer_earn(
    customer_id: str,
    title: str,
    body: str,
    url: str,
    icon: str | None,
):
    db = SessionLocal()
    try:
        subs = db.query(PushSubscription).filter(PushSubscription.customer_id == customer_id).all()
        if subs:
            _dispatch_web_push(db, subs, title=title, body=body, url=url, icon=icon)
    finally:
        db.close()


@app.on_event("startup")
def seed_superadmin():
    db = SessionLocal()
    try:
        admin_user = os.getenv("SUPERADMIN_USER", "admin")
        admin_pass = os.getenv("SUPERADMIN_PASS", "Admin2026!Seguro")
        exists = db.query(AppUser).filter(AppUser.username == admin_user).first()
        if not exists:
            db.add(AppUser(
                full_name="Administrador Principal",
                username=admin_user,
                password_hash=hash_password(admin_pass),
                role="superadmin",
            ))
            db.commit()
    finally:
        db.close()


# --- Schemas ---
class LoginRequest(BaseModel):
    username: str
    password: str


class BusinessOnboardCreate(BaseModel):
    name: str
    slug: str
    owner_name: str
    owner_username: str
    owner_password: str

    @field_validator("owner_password")
    @classmethod
    def check_pwd(cls, v):
        return validate_strong_password(v)


class EditBusinessAdminRequest(BaseModel):
    name: str
    slug: str
    owner_name: str
    owner_username: str


class ResetPasswordRequest(BaseModel):
    new_password: str

    @field_validator("new_password")
    @classmethod
    def check_pwd(cls, v):
        return validate_strong_password(v)


class BusinessSettingsUpdate(BaseModel):
    name: str
    logo_url: str | None = None
    card_bg_color: str = Field(pattern=r"^#[0-9A-Fa-f]{6}$")
    card_text_color: str = Field(pattern=r"^#[0-9A-Fa-f]{6}$")
    card_accent_color: str = Field(pattern=r"^#[0-9A-Fa-f]{6}$")
    program_type: str = Field(pattern=r"^(points|stamps)$")
    stamps_goal: int = Field(ge=2, le=30)
    earn_mode: str = Field(pattern=r"^(amount|visit|manual)$")
    points_per_unit: int = Field(ge=1)
    amount_step: float = Field(gt=0)
    verification_mode: str = Field(default="phone", pattern=r"^phone$")


class RewardCreate(BaseModel):
    title: str
    description: str | None = None
    points_cost: int = Field(ge=1)
    is_active: bool = True


ALLOWED_STAFF_ROLES = ("cashier", "supervisor", "store_manager")


class StaffCreate(BaseModel):
    full_name: str
    username: str
    password: str
    role: str = Field(default="cashier", pattern=r"^(cashier|supervisor|store_manager)$")
    is_active: bool = True

    @field_validator("password")
    @classmethod
    def check_pwd(cls, v):
        return validate_strong_password(v)


class StaffUpdate(BaseModel):
    full_name: str
    username: str
    role: str = Field(pattern=r"^(cashier|supervisor|store_manager)$")
    password: str | None = None
    is_active: bool = True

    @field_validator("password")
    @classmethod
    def check_pwd(cls, v):
        if v is not None and v.strip() != "":
            return validate_strong_password(v)
        return None


class CustomerAuthInit(BaseModel):
    business_slug: str
    full_name: str | None = None
    phone: str | None = None
    pin: str | None = None
    email: str | None = None


class CustomerVerifyOtp(BaseModel):
    business_slug: str
    email: str
    code: str


class ScanTransactionRequest(BaseModel):
    qr_token: str
    tx_type: str = Field(pattern=r"^(earn|redeem)$")
    purchase_amount: float | None = None
    quantity: int | None = None  # Cantidad de sellos o puntos manuales desde caja
    reward_id: str | None = None
    note: str | None = None


class PushSubscriptionKeys(BaseModel):
    p256dh: str
    auth: str


class PushSubscribeRequest(BaseModel):
    endpoint: str
    keys: PushSubscriptionKeys


class PushCampaignCreate(BaseModel):
    title: str = Field(min_length=2, max_length=90)
    body: str = Field(min_length=2, max_length=240)
    target_type: str = Field(default="all", pattern=r"^(all|ready_to_redeem|inactive_30d)$")


# --- Auth & Perfil ---
@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/api/auth/login")
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    ip = request.client.host if request.client else "unknown"
    check_ip_rate_limit(ip)

    user = db.query(AppUser).filter(AppUser.username == payload.username.strip()).first()
    now = datetime.now(timezone.utc)

    if not user or not user.is_active:
        log_audit(db, request, "LOGIN_FAILED_UNKNOWN_USER", metadata={"username": payload.username})
        db.commit()
        raise HTTPException(status_code=401, detail="Usuario o contraseña incorrectos")

    if user.locked_until and user.locked_until > now:
        mins = int((user.locked_until - now).total_seconds() // 60) + 1
        raise HTTPException(status_code=423, detail=f"Cuenta bloqueada por seguridad. Reintenta en {mins} min.")

    if not verify_password(payload.password, user.password_hash):
        user.failed_attempts += 1
        remaining = max(0, 5 - user.failed_attempts)
        if user.failed_attempts >= 5:
            user.locked_until = now + timedelta(minutes=15)
        log_audit(db, request, "LOGIN_FAILED_BAD_PASSWORD", actor=user)
        db.commit()
        detail = (
            "Cuenta bloqueada 15 minutos por 5 intentos fallidos."
            if remaining == 0
            else f"Contraseña incorrecta. Te quedan {remaining} intento(s)."
        )
        raise HTTPException(status_code=401, detail=detail)

    # Verificar si su comercio está suspendido
    biz = None
    if user.business_id:
        biz = db.query(Business).filter(Business.id == user.business_id).first()
        if not biz or not biz.is_active:
            raise HTTPException(status_code=403, detail="Este comercio se encuentra suspendido. Contacta al administrador.")

    user.failed_attempts = 0
    user.locked_until = None
    log_audit(db, request, "LOGIN_SUCCESS", actor=user)
    db.commit()

    return {
        "access_token": create_access_token(user),
        "user": {
            "id": str(user.id),
            "full_name": user.full_name,
            "username": user.username,
            "role": user.role,
            "business_id": str(user.business_id) if user.business_id else None,
        },
        "business": biz,
    }


@app.get("/api/auth/me")
def get_me(user: AppUser = Depends(get_current_user), db: Session = Depends(get_db)):
    biz = db.query(Business).filter(Business.id == user.business_id).first() if user.business_id else None
    return {
        "user": {
            "id": str(user.id),
            "full_name": user.full_name,
            "username": user.username,
            "role": user.role,
            "business_id": str(user.business_id) if user.business_id else None,
        },
        "business": biz,
    }


# --- SuperAdmin: Gestión Completa, Ficha 360°, Reportes y Auditoría ---
@app.get("/api/admin/businesses")
def list_businesses(admin: AppUser = Depends(require_roles("superadmin")), db: Session = Depends(get_db)):
    businesses = db.query(Business).order_by(Business.created_at.desc()).all()
    now = datetime.now(timezone.utc)
    result = []

    for b in businesses:
        staff_users = db.query(AppUser).filter(AppUser.business_id == b.id).all()
        owner = next((u for u in staff_users if u.role == "merchant_owner"), None)

        role_counts = {"merchant_owner": 0, "store_manager": 0, "supervisor": 0, "cashier": 0}
        for u in staff_users:
            if u.role in role_counts:
                role_counts[u.role] += 1

        total_rewards = db.query(Reward).filter(Reward.business_id == b.id).count()
        active_rewards = db.query(Reward).filter(Reward.business_id == b.id, Reward.is_active == True).count()
        total_cards = db.query(LoyaltyCard).filter(LoyaltyCard.business_id == b.id).count()
        total_transactions = db.query(PointTransaction).filter(PointTransaction.business_id == b.id).count()

        total_earned = (
            db.query(sql_func.coalesce(sql_func.sum(PointTransaction.points), 0))
            .filter(PointTransaction.business_id == b.id, PointTransaction.tx_type == "earn")
            .scalar()
        )
        total_redeemed = (
            db.query(sql_func.coalesce(sql_func.sum(PointTransaction.points), 0))
            .filter(PointTransaction.business_id == b.id, PointTransaction.tx_type == "redeem")
            .scalar()
        )
        last_tx_at = (
            db.query(sql_func.max(PointTransaction.created_at))
            .filter(PointTransaction.business_id == b.id)
            .scalar()
        )

        owner_locked = bool(owner and owner.locked_until and owner.locked_until > now)

        result.append({
            "business": b,
            "owner_id": str(owner.id) if owner else None,
            "owner_name": owner.full_name if owner else "",
            "owner_username": owner.username if owner else None,
            "owner_is_active": owner.is_active if owner else False,
            "owner_locked": owner_locked,
            "total_staff": len(staff_users),
            "staff_breakdown": role_counts,
            "total_rewards": total_rewards,
            "active_rewards": active_rewards,
            "total_cards": total_cards,
            "total_transactions": total_transactions,
            "total_earned": int(total_earned or 0),
            "total_redeemed": int(total_redeemed or 0),
            "last_activity_at": last_tx_at.isoformat() if last_tx_at else None,
        })
    return result


@app.get("/api/admin/businesses/{business_id}/detail")
def get_business_detail_admin(
    business_id: str,
    admin: AppUser = Depends(require_roles("superadmin")),
    db: Session = Depends(get_db),
):
    biz = db.query(Business).filter(Business.id == business_id).first()
    if not biz:
        raise HTTPException(status_code=404, detail="Comercio no encontrado")

    now = datetime.now(timezone.utc)
    staff_rows = (
        db.query(AppUser)
        .filter(AppUser.business_id == biz.id)
        .order_by(AppUser.created_at.asc())
        .all()
    )
    staff = [
        {
            "id": str(u.id),
            "full_name": u.full_name,
            "username": u.username,
            "role": u.role,
            "is_active": u.is_active,
            "failed_attempts": u.failed_attempts,
            "is_locked": bool(u.locked_until and u.locked_until > now),
            "created_at": u.created_at.isoformat() if u.created_at else None,
        }
        for u in staff_rows
    ]

    rewards_rows = (
        db.query(Reward)
        .filter(Reward.business_id == biz.id)
        .order_by(Reward.points_cost.asc())
        .all()
    )
    rewards = [
        {
            "id": str(r.id),
            "title": r.title,
            "description": r.description,
            "points_cost": r.points_cost,
            "is_active": r.is_active,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rewards_rows
    ]

    total_cards_count = db.query(LoyaltyCard).filter(LoyaltyCard.business_id == biz.id).count()
    card_rows = (
        db.query(LoyaltyCard, EndCustomer)
        .join(EndCustomer, LoyaltyCard.customer_id == EndCustomer.id)
        .filter(LoyaltyCard.business_id == biz.id)
        .order_by(LoyaltyCard.points_balance.desc(), LoyaltyCard.created_at.desc())
        .limit(500)
        .all()
    )
    cards = [
        {
            "id": str(c.id),
            "customer_name": cust.full_name,
            "customer_phone": cust.phone or cust.email or "—",
            "points_balance": c.points_balance,
            "qr_token": c.qr_token,
            "created_at": c.created_at.isoformat() if c.created_at else None,
        }
        for c, cust in card_rows
    ]

    total_transactions_count = db.query(PointTransaction).filter(PointTransaction.business_id == biz.id).count()
    tx_rows = (
        db.query(PointTransaction, LoyaltyCard, EndCustomer, AppUser)
        .join(LoyaltyCard, PointTransaction.card_id == LoyaltyCard.id)
        .join(EndCustomer, LoyaltyCard.customer_id == EndCustomer.id)
        .outerjoin(AppUser, PointTransaction.processed_by == AppUser.id)
        .filter(PointTransaction.business_id == biz.id)
        .order_by(PointTransaction.created_at.desc())
        .limit(500)
        .all()
    )
    recent_transactions = [
        {
            "id": str(tx.id),
            "customer_name": cust.full_name,
            "tx_type": tx.tx_type,
            "points": tx.points,
            "note": tx.note,
            "processed_by": actor.full_name if actor else "Sistema",
            "created_at": tx.created_at.isoformat() if tx.created_at else None,
        }
        for tx, _, cust, actor in tx_rows
    ]

    return {
        "business": biz,
        "staff": staff,
        "rewards": rewards,
        "cards": cards,
        "total_cards": total_cards_count,
        "recent_transactions": recent_transactions,
        "total_transactions": total_transactions_count,
    }


@app.post("/api/admin/businesses")
def create_business_with_owner(
    payload: BusinessOnboardCreate,
    request: Request,
    admin: AppUser = Depends(require_roles("superadmin")),
    db: Session = Depends(get_db),
):
    clean_slug = re.sub(r"[^a-z0-9-]", "", payload.slug.lower().strip())
    if not clean_slug:
        raise HTTPException(status_code=400, detail="Slug inválido")

    if db.query(Business).filter(Business.slug == clean_slug).first():
        raise HTTPException(status_code=400, detail="Ya existe un comercio con ese identificador (slug)")
    if db.query(AppUser).filter(AppUser.username == payload.owner_username.strip()).first():
        raise HTTPException(status_code=400, detail="Ese nombre de usuario ya está en uso")

    biz = Business(name=payload.name.strip(), slug=clean_slug)
    db.add(biz)
    db.flush()

    owner = AppUser(
        business_id=biz.id,
        full_name=payload.owner_name.strip(),
        username=payload.owner_username.strip(),
        password_hash=hash_password(payload.owner_password),
        role="merchant_owner",
    )
    db.add(owner)
    log_audit(db, request, "BUSINESS_CREATED", actor=admin, business_id=biz.id, target_type="business", target_id=biz.id)
    db.commit()
    db.refresh(biz)
    return {"business": biz, "owner_username": owner.username}


@app.put("/api/admin/businesses/{business_id}")
def update_business_admin(
    business_id: str,
    payload: EditBusinessAdminRequest,
    request: Request,
    admin: AppUser = Depends(require_roles("superadmin")),
    db: Session = Depends(get_db),
):
    biz = db.query(Business).filter(Business.id == business_id).first()
    if not biz:
        raise HTTPException(status_code=404, detail="Comercio no encontrado")

    clean_slug = re.sub(r"[^a-z0-9-]", "", payload.slug.lower().strip())
    if not clean_slug:
        raise HTTPException(status_code=400, detail="Slug inválido")

    if clean_slug != biz.slug:
        if db.query(Business).filter(Business.slug == clean_slug).first():
            raise HTTPException(status_code=400, detail="Ya existe otro comercio con ese slug")

    biz.name = payload.name.strip()
    biz.slug = clean_slug

    owner = db.query(AppUser).filter(AppUser.business_id == biz.id, AppUser.role == "merchant_owner").first()
    if owner:
        clean_username = payload.owner_username.strip()
        if not clean_username:
            raise HTTPException(status_code=400, detail="El usuario del dueño es obligatorio")
        if clean_username != owner.username:
            if db.query(AppUser).filter(AppUser.username == clean_username).first():
                raise HTTPException(status_code=400, detail="Ese nombre de usuario ya está en uso")
        owner.full_name = payload.owner_name.strip()
        owner.username = clean_username

    log_audit(
        db,
        request,
        "BUSINESS_UPDATED_ADMIN",
        actor=admin,
        business_id=biz.id,
        target_type="business",
        target_id=biz.id,
        metadata={"name": biz.name, "slug": biz.slug},
    )
    db.commit()
    db.refresh(biz)
    return biz


@app.patch("/api/admin/businesses/{business_id}/toggle")
def toggle_business_status(
    business_id: str,
    request: Request,
    admin: AppUser = Depends(require_roles("superadmin")),
    db: Session = Depends(get_db),
):
    biz = db.query(Business).filter(Business.id == business_id).first()
    if not biz:
        raise HTTPException(status_code=404, detail="Comercio no encontrado")
    biz.is_active = not biz.is_active
    log_audit(db, request, "BUSINESS_STATUS_TOGGLED", actor=admin, business_id=biz.id, metadata={"is_active": biz.is_active})
    db.commit()
    return biz


@app.post("/api/admin/businesses/{business_id}/reset-owner-password")
def reset_owner_password(
    business_id: str,
    payload: ResetPasswordRequest,
    request: Request,
    admin: AppUser = Depends(require_roles("superadmin")),
    db: Session = Depends(get_db),
):
    owner = db.query(AppUser).filter(AppUser.business_id == business_id, AppUser.role == "merchant_owner").first()
    if not owner:
        raise HTTPException(status_code=404, detail="Dueño no encontrado")
    owner.password_hash = hash_password(payload.new_password)
    owner.failed_attempts = 0
    owner.locked_until = None
    log_audit(db, request, "OWNER_PASSWORD_RESET", actor=admin, business_id=business_id, target_id=owner.id)
    db.commit()
    return {"status": "ok"}


@app.patch("/api/admin/users/{user_id}/toggle")
def admin_toggle_user(
    user_id: str,
    request: Request,
    admin: AppUser = Depends(require_roles("superadmin")),
    db: Session = Depends(get_db),
):
    target_user = db.query(AppUser).filter(AppUser.id == user_id, AppUser.role != "superadmin").first()
    if not target_user:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")

    target_user.is_active = not target_user.is_active
    if target_user.is_active:
        target_user.failed_attempts = 0
        target_user.locked_until = None

    log_audit(
        db,
        request,
        "ADMIN_USER_TOGGLED",
        actor=admin,
        business_id=target_user.business_id,
        target_type="user",
        target_id=target_user.id,
        metadata={"username": target_user.username, "is_active": target_user.is_active},
    )
    db.commit()
    return {"id": str(target_user.id), "is_active": target_user.is_active}


@app.post("/api/admin/users/{user_id}/reset-password")
def admin_reset_any_user_password(
    user_id: str,
    payload: ResetPasswordRequest,
    request: Request,
    admin: AppUser = Depends(require_roles("superadmin")),
    db: Session = Depends(get_db),
):
    target_user = db.query(AppUser).filter(AppUser.id == user_id, AppUser.role != "superadmin").first()
    if not target_user:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")

    target_user.password_hash = hash_password(payload.new_password)
    target_user.failed_attempts = 0
    target_user.locked_until = None

    log_audit(
        db,
        request,
        "ADMIN_USER_PASSWORD_RESET",
        actor=admin,
        business_id=target_user.business_id,
        target_type="user",
        target_id=target_user.id,
        metadata={"username": target_user.username},
    )
    db.commit()
    return {"status": "ok"}


@app.get("/api/admin/audit-logs")
def list_admin_audit_logs(
    page: int = 1,
    page_size: int = 12,
    business_id: str | None = None,
    category: str | None = None,
    admin: AppUser = Depends(require_roles("superadmin")),
    db: Session = Depends(get_db),
):
    page = max(1, page)
    page_size = min(max(1, page_size), 50)

    query = (
        db.query(AuditLog, AppUser, Business)
        .outerjoin(AppUser, AuditLog.actor_user_id == AppUser.id)
        .outerjoin(Business, AuditLog.business_id == Business.id)
    )

    if business_id:
        query = query.filter(AuditLog.business_id == business_id)

    if category == "auth":
        query = query.filter(AuditLog.action.ilike("LOGIN_%"))
    elif category == "failed":
        query = query.filter(AuditLog.action.ilike("LOGIN_FAILED%"))
    elif category == "business":
        query = query.filter(AuditLog.action.ilike("BUSINESS_%"))
    elif category == "security":
        query = query.filter(
            (AuditLog.action.ilike("%PASSWORD%"))
            | (AuditLog.action.ilike("%TOGGLED%"))
            | (AuditLog.action.ilike("%DELETED%"))
        )

    total = query.count()
    total_pages = max(1, math.ceil(total / page_size))
    rows = (
        query.order_by(AuditLog.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    items = [
        {
            "id": str(log.id),
            "action": log.action,
            "actor_name": actor.full_name if actor else "Sistema / Anónimo",
            "actor_username": actor.username if actor else None,
            "business_name": biz.name if biz else "Plataforma Central",
            "ip_address": log.ip_address or "—",
            "metadata": log.metadata_json or {},
            "created_at": log.created_at.isoformat() if log.created_at else None,
        }
        for log, actor, biz in rows
    ]
    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
    }


# --- Comercio: Métricas, Configuración, Logo, Premios, Equipo y Notificaciones Push ---
@app.get("/api/merchant/overview")
def merchant_overview(
    user: AppUser = Depends(require_roles("merchant_owner", "store_manager", "supervisor")),
    db: Session = Depends(get_db),
):
    total_cards = db.query(LoyaltyCard).filter(LoyaltyCard.business_id == user.business_id).count()
    total_earned = (
        db.query(sql_func.coalesce(sql_func.sum(PointTransaction.points), 0))
        .filter(PointTransaction.business_id == user.business_id, PointTransaction.tx_type == "earn")
        .scalar()
    )
    total_redeemed = (
        db.query(sql_func.coalesce(sql_func.sum(PointTransaction.points), 0))
        .filter(PointTransaction.business_id == user.business_id, PointTransaction.tx_type == "redeem")
        .scalar()
    )
    active_rewards = (
        db.query(Reward)
        .filter(Reward.business_id == user.business_id, Reward.is_active == True)
        .count()
    )
    return {
        "total_cards": total_cards,
        "total_earned": int(total_earned or 0),
        "total_redeemed": int(total_redeemed or 0),
        "active_rewards": active_rewards,
    }


@app.get("/api/merchant/transactions")
def merchant_transactions(
    page: int = 1,
    page_size: int = 10,
    customer_id: str | None = None,
    tx_type: str | None = None,
    search: str | None = None,
    user: AppUser = Depends(require_roles("merchant_owner", "store_manager", "supervisor")),
    db: Session = Depends(get_db),
):
    page = max(1, page)
    page_size = min(max(1, page_size), 50)

    query = (
        db.query(PointTransaction, LoyaltyCard, EndCustomer)
        .join(LoyaltyCard, PointTransaction.card_id == LoyaltyCard.id)
        .join(EndCustomer, LoyaltyCard.customer_id == EndCustomer.id)
        .filter(PointTransaction.business_id == user.business_id)
    )

    if customer_id:
        query = query.filter(EndCustomer.id == customer_id)
    if tx_type in ("earn", "redeem"):
        query = query.filter(PointTransaction.tx_type == tx_type)
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            (EndCustomer.full_name.ilike(term)) | (EndCustomer.phone.ilike(term))
        )

    total = query.count()
    total_pages = max(1, math.ceil(total / page_size))
    rows = (
        query.order_by(PointTransaction.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    items = [
        {
            "id": str(tx.id),
            "customer_id": str(cust.id),
            "customer_name": cust.full_name,
            "customer_phone": cust.phone or cust.email or "—",
            "tx_type": tx.tx_type,
            "points": tx.points,
            "purchase_amount": float(tx.purchase_amount) if tx.purchase_amount else None,
            "note": tx.note,
            "created_at": tx.created_at.isoformat(),
        }
        for tx, _, cust in rows
    ]
    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
    }


@app.get("/api/merchant/customers")
def merchant_customers(
    page: int = 1,
    page_size: int = 10,
    search: str | None = None,
    all_records: bool = False,
    user: AppUser = Depends(require_roles("merchant_owner", "store_manager", "supervisor")),
    db: Session = Depends(get_db),
):
    query = (
        db.query(LoyaltyCard, EndCustomer)
        .join(EndCustomer, LoyaltyCard.customer_id == EndCustomer.id)
        .filter(LoyaltyCard.business_id == user.business_id)
    )

    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            (EndCustomer.full_name.ilike(term))
            | (EndCustomer.phone.ilike(term))
            | (EndCustomer.email.ilike(term))
        )

    total = query.count()
    query = query.order_by(LoyaltyCard.points_balance.desc(), EndCustomer.full_name.asc())

    if all_records:
        rows = query.all()
        total_pages = 1
    else:
        page = max(1, page)
        page_size = min(max(1, page_size), 50)
        total_pages = max(1, math.ceil(total / page_size))
        rows = query.offset((page - 1) * page_size).limit(page_size).all()

    items = [
        {
            "id": str(cust.id),
            "full_name": cust.full_name,
            "phone": cust.phone or "",
            "email": cust.email or "",
            "points_balance": card.points_balance,
            "qr_token": card.qr_token,
            "created_at": card.created_at.isoformat(),
        }
        for card, cust in rows
    ]
    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
    }


@app.put("/api/merchant/settings")
def update_merchant_settings(
    payload: BusinessSettingsUpdate,
    request: Request,
    user: AppUser = Depends(require_roles("merchant_owner", "store_manager")),
    db: Session = Depends(get_db),
):
    biz = db.query(Business).filter(Business.id == user.business_id).first()
    for field, value in payload.model_dump().items():
        setattr(biz, field, value)
    log_audit(db, request, "MERCHANT_SETTINGS_UPDATED", actor=user, target_type="business", target_id=biz.id)
    db.commit()
    db.refresh(biz)
    return biz


@app.post("/api/merchant/logo")
async def upload_merchant_logo(
    request: Request,
    file: UploadFile = File(...),
    user: AppUser = Depends(require_roles("merchant_owner", "store_manager")),
    db: Session = Depends(get_db),
):
    if file.content_type not in ["image/png", "image/jpeg", "image/webp"]:
        raise HTTPException(status_code=400, detail="Solo se permiten imágenes PNG, JPG o WEBP")
    content = await file.read()
    if len(content) > 2 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="El logo no debe superar los 2 MB")

    supa_url = os.getenv("SUPABASE_URL", "").rstrip("/")
    supa_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
    if not supa_url or not supa_key:
        raise HTTPException(status_code=500, detail="Falta configurar SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env")

    ext = file.filename.split(".")[-1] if "." in file.filename else "png"
    path = f"{user.business_id}/{secrets.token_hex(8)}.{ext}"
    upload_endpoint = f"{supa_url}/storage/v1/object/business-logos/{path}"

    async with httpx.AsyncClient() as client:
        res = await client.post(
            upload_endpoint,
            content=content,
            headers={
                "apikey": supa_key,
                "Authorization": f"Bearer {supa_key}",
                "Content-Type": file.content_type,
            },
        )
    if res.status_code not in (200, 201):
        raise HTTPException(status_code=500, detail="Error al subir logo a Supabase Storage")

    public_url = f"{supa_url}/storage/v1/object/public/business-logos/{path}"
    biz = db.query(Business).filter(Business.id == user.business_id).first()
    biz.logo_url = public_url
    log_audit(db, request, "MERCHANT_LOGO_UPLOADED", actor=user)
    db.commit()
    return {"logo_url": public_url}


@app.get("/api/merchant/rewards")
def list_merchant_rewards(
    user: AppUser = Depends(require_roles("merchant_owner", "store_manager", "supervisor", "cashier")),
    db: Session = Depends(get_db),
):
    return (
        db.query(Reward)
        .filter(Reward.business_id == user.business_id)
        .order_by(Reward.points_cost.asc())
        .all()
    )


@app.post("/api/merchant/rewards")
def create_reward(
    payload: RewardCreate,
    request: Request,
    user: AppUser = Depends(require_roles("merchant_owner", "store_manager", "supervisor")),
    db: Session = Depends(get_db),
):
    reward = Reward(business_id=user.business_id, **payload.model_dump())
    db.add(reward)
    log_audit(db, request, "REWARD_CREATED", actor=user, target_type="reward", metadata={"title": payload.title})
    db.commit()
    db.refresh(reward)
    return reward


@app.patch("/api/merchant/rewards/{reward_id}/toggle")
def toggle_reward(
    reward_id: str,
    request: Request,
    user: AppUser = Depends(require_roles("merchant_owner", "store_manager", "supervisor")),
    db: Session = Depends(get_db),
):
    reward = db.query(Reward).filter(Reward.id == reward_id, Reward.business_id == user.business_id).first()
    if not reward:
        raise HTTPException(status_code=404, detail="Beneficio no encontrado")
    reward.is_active = not reward.is_active
    log_audit(db, request, "REWARD_TOGGLED", actor=user, target_type="reward", target_id=reward.id)
    db.commit()
    return reward


@app.put("/api/merchant/rewards/{reward_id}")
def update_reward(
    reward_id: str,
    payload: RewardCreate,
    request: Request,
    user: AppUser = Depends(require_roles("merchant_owner", "store_manager", "supervisor")),
    db: Session = Depends(get_db),
):
    reward = db.query(Reward).filter(Reward.id == reward_id, Reward.business_id == user.business_id).first()
    if not reward:
        raise HTTPException(status_code=404, detail="Beneficio no encontrado")

    reward.title = payload.title.strip()
    reward.description = payload.description.strip() if payload.description else None
    reward.points_cost = payload.points_cost
    reward.is_active = payload.is_active

    log_audit(db, request, "REWARD_UPDATED", actor=user, target_type="reward", target_id=reward.id, metadata={"title": reward.title})
    db.commit()
    db.refresh(reward)
    return reward


@app.delete("/api/merchant/rewards/{reward_id}")
def delete_reward(
    reward_id: str,
    request: Request,
    user: AppUser = Depends(require_roles("merchant_owner", "store_manager", "supervisor")),
    db: Session = Depends(get_db),
):
    reward = db.query(Reward).filter(Reward.id == reward_id, Reward.business_id == user.business_id).first()
    if not reward:
        raise HTTPException(status_code=404, detail="Beneficio no encontrado")

    db.query(PointTransaction).filter(PointTransaction.reward_id == reward.id).update({"reward_id": None})

    title_deleted = reward.title
    db.delete(reward)
    log_audit(db, request, "REWARD_DELETED", actor=user, target_type="reward", metadata={"title": title_deleted})
    db.commit()
    return {"status": "deleted", "id": reward_id}


# --- Notificaciones Push del Comercio (Envío, Segmentación, Historial y Reenvío) ---
def _get_target_subscriptions_for_business(
    db: Session,
    business_id,
    target_type: str,
) -> list[PushSubscription]:
    base_query = (
        db.query(PushSubscription)
        .join(LoyaltyCard, PushSubscription.customer_id == LoyaltyCard.customer_id)
        .filter(LoyaltyCard.business_id == business_id)
    )

    if target_type == "ready_to_redeem":
        min_cost = (
            db.query(sql_func.min(Reward.points_cost))
            .filter(Reward.business_id == business_id, Reward.is_active == True)
            .scalar()
        )
        if min_cost is None:
            return []
        base_query = base_query.filter(LoyaltyCard.points_balance >= min_cost)
    elif target_type == "inactive_30d":
        cutoff = datetime.now(timezone.utc) - timedelta(days=30)
        recent_card_ids = (
            db.query(PointTransaction.card_id)
            .filter(
                PointTransaction.business_id == business_id,
                PointTransaction.created_at >= cutoff,
            )
            .distinct()
        )
        base_query = base_query.filter(~LoyaltyCard.id.in_(recent_card_ids))

    return base_query.distinct().all()


@app.get("/api/merchant/notifications/stats")
def merchant_notifications_stats(
    user: AppUser = Depends(require_roles("merchant_owner", "store_manager", "supervisor")),
    db: Session = Depends(get_db),
):
    all_subs = _get_target_subscriptions_for_business(db, user.business_id, "all")
    ready_subs = _get_target_subscriptions_for_business(db, user.business_id, "ready_to_redeem")
    inactive_subs = _get_target_subscriptions_for_business(db, user.business_id, "inactive_30d")
    subscribed_customers = len({str(s.customer_id) for s in all_subs})

    return {
        "subscribed_customers": subscribed_customers,
        "subscribed_devices": len(all_subs),
        "ready_devices": len(ready_subs),
        "inactive_devices": len(inactive_subs),
        "vapid_configured": bool(os.getenv("VAPID_PRIVATE_KEY", "").strip()),
    }


@app.get("/api/merchant/notifications")
def list_merchant_notifications(
    page: int = 1,
    page_size: int = 8,
    search: str | None = None,
    user: AppUser = Depends(require_roles("merchant_owner", "store_manager", "supervisor")),
    db: Session = Depends(get_db),
):
    page = max(1, page)
    page_size = min(max(1, page_size), 50)

    query = (
        db.query(PushCampaign, AppUser)
        .outerjoin(AppUser, PushCampaign.created_by == AppUser.id)
        .filter(PushCampaign.business_id == user.business_id)
    )

    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            (PushCampaign.title.ilike(term)) | (PushCampaign.body.ilike(term))
        )

    total = query.count()
    total_pages = max(1, math.ceil(total / page_size))
    rows = (
        query.order_by(PushCampaign.last_sent_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    items = [
        {
            "id": str(c.id),
            "title": c.title,
            "body": c.body,
            "target_type": c.target_type,
            "recipients_count": c.recipients_count,
            "sent_count": c.sent_count,
            "failed_count": c.failed_count,
            "times_sent": c.times_sent,
            "created_by": actor.full_name if actor else "Sistema",
            "last_sent_at": c.last_sent_at.isoformat() if c.last_sent_at else None,
            "created_at": c.created_at.isoformat() if c.created_at else None,
        }
        for c, actor in rows
    ]
    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
    }


@app.post("/api/merchant/notifications")
def create_and_send_notification(
    payload: PushCampaignCreate,
    request: Request,
    user: AppUser = Depends(require_roles("merchant_owner", "store_manager", "supervisor")),
    db: Session = Depends(get_db),
):
    if not os.getenv("VAPID_PRIVATE_KEY", "").strip():
        raise HTTPException(
            status_code=503,
            detail="Falta configurar VAPID_PRIVATE_KEY en el servidor para enviar notificaciones push.",
        )

    biz = db.query(Business).filter(Business.id == user.business_id).first()
    subs = _get_target_subscriptions_for_business(db, user.business_id, payload.target_type)
    if not subs:
        raise HTTPException(
            status_code=400,
            detail="Aún no hay clientes con notificaciones activadas en el segmento elegido.",
        )

    sent, failed = _dispatch_web_push(
        db=db,
        subscriptions=subs,
        title=payload.title.strip(),
        body=payload.body.strip(),
        url=f"/c/{biz.slug}",
        icon=biz.logo_url,
    )

    campaign = PushCampaign(
        business_id=user.business_id,
        created_by=user.id,
        title=payload.title.strip(),
        body=payload.body.strip(),
        target_type=payload.target_type,
        recipients_count=len(subs),
        sent_count=sent,
        failed_count=failed,
        times_sent=1,
    )
    db.add(campaign)
    log_audit(
        db,
        request,
        "PUSH_CAMPAIGN_SENT",
        actor=user,
        target_type="push_campaign",
        metadata={"title": campaign.title, "sent": sent, "target": payload.target_type},
    )
    db.commit()
    db.refresh(campaign)

    return {
        "id": str(campaign.id),
        "title": campaign.title,
        "body": campaign.body,
        "target_type": campaign.target_type,
        "recipients_count": campaign.recipients_count,
        "sent_count": campaign.sent_count,
        "failed_count": campaign.failed_count,
        "times_sent": campaign.times_sent,
        "last_sent_at": campaign.last_sent_at.isoformat() if campaign.last_sent_at else None,
    }


@app.post("/api/merchant/notifications/{campaign_id}/resend")
def resend_merchant_notification(
    campaign_id: str,
    request: Request,
    user: AppUser = Depends(require_roles("merchant_owner", "store_manager", "supervisor")),
    db: Session = Depends(get_db),
):
    if not os.getenv("VAPID_PRIVATE_KEY", "").strip():
        raise HTTPException(
            status_code=503,
            detail="Falta configurar VAPID_PRIVATE_KEY en el servidor para enviar notificaciones push.",
        )

    campaign = (
        db.query(PushCampaign)
        .filter(PushCampaign.id == campaign_id, PushCampaign.business_id == user.business_id)
        .first()
    )
    if not campaign:
        raise HTTPException(status_code=404, detail="Notificación no encontrada en el historial")

    biz = db.query(Business).filter(Business.id == user.business_id).first()
    subs = _get_target_subscriptions_for_business(db, user.business_id, campaign.target_type)
    if not subs:
        raise HTTPException(
            status_code=400,
            detail="No hay dispositivos suscritos activos para volver a enviar esta notificación.",
        )

    sent, failed = _dispatch_web_push(
        db=db,
        subscriptions=subs,
        title=campaign.title,
        body=campaign.body,
        url=f"/c/{biz.slug}",
        icon=biz.logo_url,
    )

    campaign.recipients_count = len(subs)
    campaign.sent_count = sent
    campaign.failed_count = failed
    campaign.times_sent = (campaign.times_sent or 1) + 1
    campaign.last_sent_at = datetime.now(timezone.utc)

    log_audit(
        db,
        request,
        "PUSH_CAMPAIGN_RESENT",
        actor=user,
        target_type="push_campaign",
        target_id=campaign.id,
        metadata={"title": campaign.title, "sent": sent, "times_sent": campaign.times_sent},
    )
    db.commit()
    db.refresh(campaign)

    return {
        "id": str(campaign.id),
        "title": campaign.title,
        "body": campaign.body,
        "target_type": campaign.target_type,
        "recipients_count": campaign.recipients_count,
        "sent_count": campaign.sent_count,
        "failed_count": campaign.failed_count,
        "times_sent": campaign.times_sent,
        "last_sent_at": campaign.last_sent_at.isoformat() if campaign.last_sent_at else None,
    }


# --- Equipo y Roles Predefinidos ---
@app.get("/api/merchant/cashiers")
def list_cashiers(
    user: AppUser = Depends(require_roles("merchant_owner", "store_manager")),
    db: Session = Depends(get_db),
):
    staff = (
        db.query(AppUser)
        .filter(
            AppUser.business_id == user.business_id,
            AppUser.role.in_(ALLOWED_STAFF_ROLES),
        )
        .order_by(AppUser.created_at.desc())
        .all()
    )
    return [
        {
            "id": str(c.id),
            "full_name": c.full_name,
            "username": c.username,
            "role": c.role,
            "is_active": c.is_active,
            "created_at": c.created_at.isoformat() if c.created_at else None,
        }
        for c in staff
    ]


@app.post("/api/merchant/cashiers")
def create_cashier(
    payload: StaffCreate,
    request: Request,
    user: AppUser = Depends(require_roles("merchant_owner", "store_manager")),
    db: Session = Depends(get_db),
):
    clean_username = payload.username.strip()
    if not clean_username:
        raise HTTPException(status_code=400, detail="El nombre de usuario es obligatorio")
    if db.query(AppUser).filter(AppUser.username == clean_username).first():
        raise HTTPException(status_code=400, detail="Ese nombre de usuario ya está en uso")

    member = AppUser(
        business_id=user.business_id,
        full_name=payload.full_name.strip(),
        username=clean_username,
        password_hash=hash_password(payload.password),
        role=payload.role,
        is_active=payload.is_active,
    )
    db.add(member)
    log_audit(
        db,
        request,
        "STAFF_CREATED",
        actor=user,
        target_type="user",
        metadata={"username": member.username, "role": member.role},
    )
    db.commit()
    db.refresh(member)
    return {
        "id": str(member.id),
        "full_name": member.full_name,
        "username": member.username,
        "role": member.role,
        "is_active": member.is_active,
        "created_at": member.created_at.isoformat() if member.created_at else None,
    }


@app.put("/api/merchant/cashiers/{staff_id}")
def update_cashier(
    staff_id: str,
    payload: StaffUpdate,
    request: Request,
    user: AppUser = Depends(require_roles("merchant_owner", "store_manager")),
    db: Session = Depends(get_db),
):
    member = (
        db.query(AppUser)
        .filter(
            AppUser.id == staff_id,
            AppUser.business_id == user.business_id,
            AppUser.role.in_(ALLOWED_STAFF_ROLES),
        )
        .first()
    )
    if not member:
        raise HTTPException(status_code=404, detail="Integrante no encontrado")

    clean_username = payload.username.strip()
    if not clean_username:
        raise HTTPException(status_code=400, detail="El nombre de usuario es obligatorio")
    if clean_username != member.username:
        if db.query(AppUser).filter(AppUser.username == clean_username).first():
            raise HTTPException(status_code=400, detail="Ese nombre de usuario ya está en uso")

    member.full_name = payload.full_name.strip()
    member.username = clean_username
    member.role = payload.role
    member.is_active = payload.is_active
    if payload.password:
        member.password_hash = hash_password(payload.password)
        member.failed_attempts = 0
        member.locked_until = None

    log_audit(
        db,
        request,
        "STAFF_UPDATED",
        actor=user,
        target_type="user",
        target_id=member.id,
        metadata={"username": member.username, "role": member.role},
    )
    db.commit()
    db.refresh(member)
    return {
        "id": str(member.id),
        "full_name": member.full_name,
        "username": member.username,
        "role": member.role,
        "is_active": member.is_active,
        "created_at": member.created_at.isoformat() if member.created_at else None,
    }


@app.patch("/api/merchant/cashiers/{cashier_id}/toggle")
def toggle_cashier(
    cashier_id: str,
    request: Request,
    user: AppUser = Depends(require_roles("merchant_owner", "store_manager")),
    db: Session = Depends(get_db),
):
    member = (
        db.query(AppUser)
        .filter(
            AppUser.id == cashier_id,
            AppUser.business_id == user.business_id,
            AppUser.role.in_(ALLOWED_STAFF_ROLES),
        )
        .first()
    )
    if not member:
        raise HTTPException(status_code=404, detail="Integrante no encontrado")
    member.is_active = not member.is_active
    log_audit(db, request, "STAFF_TOGGLED", actor=user, target_id=member.id, metadata={"is_active": member.is_active})
    db.commit()
    return {
        "id": str(member.id),
        "full_name": member.full_name,
        "username": member.username,
        "role": member.role,
        "is_active": member.is_active,
        "created_at": member.created_at.isoformat() if member.created_at else None,
    }


@app.delete("/api/merchant/cashiers/{staff_id}")
def delete_cashier(
    staff_id: str,
    request: Request,
    user: AppUser = Depends(require_roles("merchant_owner", "store_manager")),
    db: Session = Depends(get_db),
):
    if str(user.id) == staff_id:
        raise HTTPException(status_code=400, detail="No puedes eliminar tu propio usuario activo")

    member = (
        db.query(AppUser)
        .filter(
            AppUser.id == staff_id,
            AppUser.business_id == user.business_id,
            AppUser.role.in_(ALLOWED_STAFF_ROLES),
        )
        .first()
    )
    if not member:
        raise HTTPException(status_code=404, detail="Integrante no encontrado")

    db.query(PointTransaction).filter(PointTransaction.processed_by == member.id).update({"processed_by": None})

    username_deleted = member.username
    db.delete(member)
    log_audit(db, request, "STAFF_DELETED", actor=user, target_type="user", metadata={"username": username_deleted})
    db.commit()
    return {"status": "deleted", "id": staff_id}


# --- Público / Cliente Final & Suscripción Push ---
@app.get("/api/public/push/vapid-public-key")
def get_vapid_public_key():
    return {"public_key": os.getenv("VAPID_PUBLIC_KEY", "").strip()}


@app.post("/api/public/cards/{qr_token}/push-subscribe")
def subscribe_card_push(
    qr_token: str,
    payload: PushSubscribeRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    card = db.query(LoyaltyCard).filter(LoyaltyCard.qr_token == qr_token).first()
    if not card:
        raise HTTPException(status_code=404, detail="Tarjeta no encontrada")

    clean_endpoint = payload.endpoint.strip()
    existing = db.query(PushSubscription).filter(PushSubscription.endpoint == clean_endpoint).first()
    ua = request.headers.get("user-agent", "")[:250]

    if existing:
        existing.customer_id = card.customer_id
        existing.p256dh = payload.keys.p256dh
        existing.auth = payload.keys.auth
        existing.user_agent = ua
    else:
        db.add(PushSubscription(
            customer_id=card.customer_id,
            endpoint=clean_endpoint,
            p256dh=payload.keys.p256dh,
            auth=payload.keys.auth,
            user_agent=ua,
        ))

    db.commit()
    return {"status": "subscribed"}


@app.get("/api/public/businesses/{slug}")
def get_public_business(slug: str, db: Session = Depends(get_db)):
    biz = db.query(Business).filter(Business.slug == slug, Business.is_active == True).first()
    if not biz:
        raise HTTPException(status_code=404, detail="Comercio no encontrado")
    rewards = (
        db.query(Reward)
        .filter(Reward.business_id == biz.id, Reward.is_active == True)
        .order_by(Reward.points_cost.asc())
        .all()
    )
    return {"business": biz, "rewards": rewards}


def _get_or_create_card(db: Session, biz: Business, customer: EndCustomer) -> LoyaltyCard:
    card = db.query(LoyaltyCard).filter(
        LoyaltyCard.business_id == biz.id,
        LoyaltyCard.customer_id == customer.id,
    ).first()
    if not card:
        card = LoyaltyCard(
            business_id=biz.id,
            customer_id=customer.id,
            qr_token=f"ly_{secrets.token_urlsafe(14)}",
            points_balance=0,
        )
        db.add(card)
        db.flush()
    return card


@app.post("/api/public/customers/access")
def customer_access_init(payload: CustomerAuthInit, db: Session = Depends(get_db)):
    biz = db.query(Business).filter(Business.slug == payload.business_slug, Business.is_active == True).first()
    if not biz:
        raise HTTPException(status_code=404, detail="Comercio no encontrado")

    # Modo 1: Teléfono + PIN de 4 dígitos (ISO 27001 A.8.5)
    if biz.verification_mode == "phone":
        if not payload.phone:
            raise HTTPException(status_code=400, detail="Ingresa tu número de teléfono")
        clean_phone = re.sub(r"\s+", "", payload.phone.strip())
        customer = db.query(EndCustomer).filter(EndCustomer.phone == clean_phone).first()
        now = datetime.now(timezone.utc)

        if not customer:
            if not payload.full_name or not payload.pin:
                return {"status": "NEEDS_REGISTER", "message": "Crea tu cuenta con nombre y PIN de 4 dígitos"}
            if not re.fullmatch(r"\d{4}", payload.pin.strip()):
                raise HTTPException(status_code=400, detail="El PIN debe tener exactamente 4 números")
            customer = EndCustomer(
                full_name=payload.full_name.strip(),
                phone=clean_phone,
                pin_hash=hash_password(payload.pin.strip()),
            )
            db.add(customer)
            db.flush()
            card = _get_or_create_card(db, biz, customer)
            db.commit()
            return {"status": "READY", "qr_token": card.qr_token, "customer_id": str(customer.id)}

        if customer.pin_locked_until and customer.pin_locked_until > now:
            raise HTTPException(status_code=423, detail="Tarjeta bloqueada 15 min por intentos fallidos.")

        if not payload.pin:
            return {"status": "NEEDS_PIN", "message": "Ingresa tu PIN de 4 dígitos para abrir tu tarjeta"}

        if not customer.pin_hash:
            if not re.fullmatch(r"\d{4}", payload.pin.strip()):
                raise HTTPException(status_code=400, detail="El PIN debe tener exactamente 4 números")
            customer.pin_hash = hash_password(payload.pin.strip())
        elif not verify_password(payload.pin.strip(), customer.pin_hash):
            customer.pin_failed_attempts += 1
            if customer.pin_failed_attempts >= 5:
                customer.pin_locked_until = now + timedelta(minutes=15)
            db.commit()
            raise HTTPException(status_code=401, detail="PIN incorrecto")

        customer.pin_failed_attempts = 0
        customer.pin_locked_until = None
        card = _get_or_create_card(db, biz, customer)
        db.commit()
        return {"status": "READY", "qr_token": card.qr_token, "customer_id": str(customer.id)}

    # Modo 2: Correo + Código OTP
    if not payload.email:
        raise HTTPException(status_code=400, detail="Ingresa tu correo electrónico")
    clean_email = payload.email.strip().lower()
    customer = db.query(EndCustomer).filter(EndCustomer.email == clean_email).first()
    if not customer:
        if not payload.full_name:
            return {"status": "NEEDS_REGISTER", "message": "Completa tu nombre para enviarte el código"}
        customer = EndCustomer(full_name=payload.full_name.strip(), email=clean_email)
        db.add(customer)
        db.flush()

    otp = f"{secrets.randbelow(900000) + 100000}"
    customer.otp_code_hash = hash_password(otp)
    customer.otp_expires_at = datetime.now(timezone.utc) + timedelta(minutes=10)
    db.commit()
    return {
        "status": "OTP_SENT",
        "message": f"Enviamos un código de 6 dígitos a {clean_email}",
        "dev_otp": otp,
    }


@app.post("/api/public/customers/verify-otp")
def customer_verify_otp(payload: CustomerVerifyOtp, db: Session = Depends(get_db)):
    biz = db.query(Business).filter(Business.slug == payload.business_slug, Business.is_active == True).first()
    customer = db.query(EndCustomer).filter(EndCustomer.email == payload.email.strip().lower()).first()
    now = datetime.now(timezone.utc)

    if not biz or not customer or not customer.otp_code_hash or not customer.otp_expires_at or customer.otp_expires_at < now:
        raise HTTPException(status_code=400, detail="Código vencido o inválido")

    if not verify_password(payload.code.strip(), customer.otp_code_hash):
        raise HTTPException(status_code=400, detail="Código incorrecto")

    customer.otp_code_hash = None
    customer.otp_expires_at = None
    card = _get_or_create_card(db, biz, customer)
    db.commit()
    return {"status": "READY", "qr_token": card.qr_token, "customer_id": str(customer.id)}


@app.get("/api/public/cards/{qr_token}")
def get_card_detail(qr_token: str, db: Session = Depends(get_db)):
    card = db.query(LoyaltyCard).filter(LoyaltyCard.qr_token == qr_token).first()
    if not card:
        raise HTTPException(status_code=404, detail="Tarjeta no encontrada")
    biz = db.query(Business).filter(Business.id == card.business_id).first()
    customer = db.query(EndCustomer).filter(EndCustomer.id == card.customer_id).first()
    rewards = (
        db.query(Reward)
        .filter(Reward.business_id == biz.id, Reward.is_active == True)
        .order_by(Reward.points_cost.asc())
        .all()
    )
    other_cards_rows = (
        db.query(LoyaltyCard, Business)
        .join(Business, LoyaltyCard.business_id == Business.id)
        .filter(LoyaltyCard.customer_id == customer.id)
        .all()
    )
    wallet_cards = [
        {
            "qr_token": c.qr_token,
            "points_balance": c.points_balance,
            "business_name": b.name,
            "business_slug": b.slug,
            "logo_url": b.logo_url,
            "card_bg_color": b.card_bg_color,
            "card_text_color": b.card_text_color,
        }
        for c, b in other_cards_rows
    ]
    return {
        "card": card,
        "business": biz,
        "customer": {"id": str(customer.id), "full_name": customer.full_name},
        "rewards": rewards,
        "wallet_cards": wallet_cards,
    }


# --- Caja / POS ---
@app.get("/api/pos/lookup/{qr_token}")
def pos_lookup_card(
    qr_token: str,
    staff: AppUser = Depends(require_roles("merchant_owner", "store_manager", "supervisor", "cashier")),
    db: Session = Depends(get_db),
):
    card = db.query(LoyaltyCard).filter(
        LoyaltyCard.qr_token == qr_token,
        LoyaltyCard.business_id == staff.business_id,
    ).first()
    if not card:
        raise HTTPException(status_code=404, detail="Esta tarjeta no pertenece a tu comercio o no existe")

    customer = db.query(EndCustomer).filter(EndCustomer.id == card.customer_id).first()
    biz = db.query(Business).filter(Business.id == staff.business_id).first()
    rewards = (
        db.query(Reward)
        .filter(Reward.business_id == staff.business_id, Reward.is_active == True)
        .order_by(Reward.points_cost.asc())
        .all()
    )
    return {
        "card": card,
        "customer_name": customer.full_name,
        "business": biz,
        "rewards": rewards,
    }


@app.post("/api/pos/transactions")
def pos_process_transaction(
    payload: ScanTransactionRequest,
    request: Request,
    background_tasks: BackgroundTasks,
    staff: AppUser = Depends(require_roles("merchant_owner", "store_manager", "supervisor", "cashier")),
    db: Session = Depends(get_db),
):
    card = (
        db.query(LoyaltyCard)
        .filter(LoyaltyCard.qr_token == payload.qr_token, LoyaltyCard.business_id == staff.business_id)
        .with_for_update()
        .first()
    )
    if not card:
        raise HTTPException(status_code=404, detail="Tarjeta no válida para este comercio")

    biz = db.query(Business).filter(Business.id == staff.business_id).first()

    if payload.tx_type == "earn":
        if biz.earn_mode == "amount":
            if not payload.purchase_amount or payload.purchase_amount <= 0:
                raise HTTPException(status_code=400, detail="Ingresa un monto de compra válido")
            steps = math.floor(Decimal(str(payload.purchase_amount)) / biz.amount_step)
            earned = int(steps) * biz.points_per_unit
            if earned <= 0:
                raise HTTPException(status_code=400, detail=f"El monto mínimo para sumar es {biz.amount_step}")
        elif biz.earn_mode == "manual":
            if not payload.quantity or payload.quantity < 1:
                raise HTTPException(status_code=400, detail="Ingresa una cantidad válida")
            earned = int(payload.quantity)
        else:
            multiplier = payload.quantity if (payload.quantity and payload.quantity >= 1) else 1
            earned = biz.points_per_unit * multiplier

        prev_balance = card.points_balance
        card.points_balance += earned
        unit_label = "sellos" if biz.program_type == "stamps" else "puntos"
        tx = PointTransaction(
            business_id=biz.id,
            card_id=card.id,
            processed_by=staff.id,
            tx_type="earn",
            purchase_amount=payload.purchase_amount,
            points=earned,
            note=payload.note or f"Acreditación (+{earned} {unit_label})",
        )
        db.add(tx)
        log_audit(db, request, "POINTS_EARNED", actor=staff, target_type="card", target_id=card.id, metadata={"amount": earned, "unit": unit_label})

        # Detectar si acaba de desbloquear un premio para personalizar el push
        newly_unlocked = (
            db.query(Reward)
            .filter(
                Reward.business_id == biz.id,
                Reward.is_active == True,
                Reward.points_cost > prev_balance,
                Reward.points_cost <= card.points_balance,
            )
            .order_by(Reward.points_cost.desc())
            .first()
        )
        db.commit()

        push_title = f"+{earned} {unit_label} en {biz.name}"
        if biz.program_type == "stamps" and card.points_balance >= biz.stamps_goal:
            push_body = f"¡Completaste tu cuponera ({card.points_balance}/{biz.stamps_goal} sellos)! Ya puedes canjear tu premio en caja."
        elif newly_unlocked:
            push_body = f"¡Desbloqueaste \"{newly_unlocked.title}\"! Tienes {card.points_balance} {unit_label} disponibles."
        else:
            push_body = f"Tu nuevo saldo es de {card.points_balance} {unit_label}. ¡Gracias por tu visita!"

        background_tasks.add_task(
            _bg_notify_customer_earn,
            str(card.customer_id),
            push_title,
            push_body,
            f"/wallet/{card.qr_token}",
            biz.logo_url,
        )

        return {"new_balance": card.points_balance, "delta": earned, "unit_label": unit_label}

    reward = db.query(Reward).filter(
        Reward.id == payload.reward_id,
        Reward.business_id == biz.id,
        Reward.is_active == True,
    ).first()
    if not reward:
        raise HTTPException(status_code=404, detail="Beneficio no disponible")
    if card.points_balance < reward.points_cost:
        raise HTTPException(status_code=400, detail="Puntos insuficientes para este beneficio")

    card.points_balance -= reward.points_cost
    tx = PointTransaction(
        business_id=biz.id,
        card_id=card.id,
        reward_id=reward.id,
        processed_by=staff.id,
        tx_type="redeem",
        points=reward.points_cost,
        note=f"Canje: {reward.title}",
    )
    db.add(tx)
    log_audit(db, request, "REWARD_REDEEMED", actor=staff, target_type="card", target_id=card.id, metadata={"reward": reward.title})
    db.commit()
    return {"new_balance": card.points_balance, "delta": -reward.points_cost, "reward_title": reward.title}