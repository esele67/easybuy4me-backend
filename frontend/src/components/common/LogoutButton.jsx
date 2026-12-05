import { useState } from "react";
import { createPortal } from "react-dom";
import { LogOut } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import ConfirmDialog from "../ui/ConfirmDialog";

export default function LogoutButton({
  className = "",
  labelClassName = "",
  onOpen,
}) {
  const { logout } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleLogout = async () => {
    setLoading(true);
    await logout();
    window.location.replace("/login");
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          onOpen?.();
          setConfirming(true);
        }}
        className={className}
        aria-label="Log out"
        title="Log out"
      >
        <LogOut size={18} className="shrink-0" />
        <span className={labelClassName}>Log out</span>
      </button>

      {createPortal(
        <ConfirmDialog
          isOpen={confirming}
          onClose={() => setConfirming(false)}
          onConfirm={handleLogout}
          title="Log out?"
          message="You will need to sign in again to access your account."
          confirmText="Log out"
          loading={loading}
        />,
        document.body
      )}
    </>
  );
}