import { LogOut, X } from 'lucide-react';

export default function LogoutConfirmModal({ open, onClose, onConfirm, userName }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
              <LogOut className="w-4 h-4" />
            </div>
            <h3 className="text-base font-bold text-slate-100">¿Cerrar sesión?</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          {userName ? (
            <>
              Estás a punto de salir de la sesión de <strong className="text-white">{userName}</strong>.
            </>
          ) : (
            'Estás a punto de salir de tu cuenta.'
          )}{' '}
          Tendrás que volver a ingresar tu usuario y contraseña para entrar.
        </p>

        <div className="flex gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium py-2.5 rounded-xl text-xs cursor-pointer transition"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 bg-red-500 hover:bg-red-400 text-white font-semibold py-2.5 rounded-xl text-xs cursor-pointer transition"
          >
            Sí, cerrar sesión
          </button>
        </div>
      </div>
    </div>
  );
}