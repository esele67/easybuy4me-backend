import { AlertTriangle } from "lucide-react";
import Button from "./Button";
import Modal from "./Modal";

const ConfirmDialog = ({
  isOpen,
  onClose,
  onConfirm,
  title = "Are you sure?",
  message = "This action cannot be undone.",
  confirmText = "Confirm",
  cancelText = "Cancel",
  variant = "danger",
  loading = false,
}) => (
  <Modal
    isOpen={isOpen}
    onClose={loading ? undefined : onClose}
    size="sm"
    showCloseButton={false}
  >
    <div className="text-center">
      <div
        className={`mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full ${
          variant === "danger"
            ? "bg-red-50 text-red-600"
            : "bg-primary-light text-primary"
        }`}
      >
        <AlertTriangle size={26} />
      </div>

      <h3 className="text-lg font-bold">{title}</h3>
      <p className="mt-2 text-sm text-text-muted">{message}</p>

      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row">
        <Button
          variant="outline"
          onClick={onClose}
          disabled={loading}
          className="sm:flex-1"
        >
          {cancelText}
        </Button>
        <Button
          variant={variant}
          onClick={onConfirm}
          loading={loading}
          className="sm:flex-1"
        >
          {confirmText}
        </Button>
      </div>
    </div>
  </Modal>
);

export default ConfirmDialog;