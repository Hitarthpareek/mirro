import { AlertDialog, Button } from "@heroui/react";

/**
 * ConfirmDialog: "Are you sure?" before something risky, in one tag.
 *
 * Copy:  this file only
 * Needs: @heroui/react, @heroui/styles, Tailwind v4
 *
 * <ConfirmDialog trigger="Delete employee" title="Delete Priya Nair?" description="This can't be undone." confirmLabel="Delete" onConfirm={remove} />
 * <ConfirmDialog status="warning" title="Discard changes?" confirmLabel="Discard" isOpen={asking} onOpenChange={setAsking} onConfirm={discard} />
 *
 * status: "danger" (default) | "warning" | "accent" | "success" | "default": icon and confirm-button colour.
 * trigger: button text (or a ReactNode); leave it out when you open it yourself with isOpen.
 * Escape and outside clicks don't close it: the user picks Cancel or the confirm button.
 * Any other prop goes to AlertDialog.Backdrop (isOpen, onOpenChange…).
 */
export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  onConfirm,
  status = "danger",
  ...props
}) {
  const danger = status === "danger";
  return (
    <AlertDialog>
      {trigger && (typeof trigger === "string" ? <Button variant={danger ? "danger" : "primary"}>{trigger}</Button> : trigger)}
      <AlertDialog.Backdrop {...props}>
        <AlertDialog.Container>
          <AlertDialog.Dialog className="sm:max-w-sm">
            <AlertDialog.Header>
              <AlertDialog.Icon status={status} />
              <AlertDialog.Heading>{title}</AlertDialog.Heading>
            </AlertDialog.Header>
            {description && (
              <AlertDialog.Body>
                <p>{description}</p>
              </AlertDialog.Body>
            )}
            <AlertDialog.Footer>
              <Button slot="close" variant="tertiary">
                {cancelLabel}
              </Button>
              <Button slot="close" variant={danger ? "danger" : "primary"} onPress={onConfirm}>
                {confirmLabel}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog>
  );
}
