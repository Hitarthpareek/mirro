import { Alert } from "@heroui/react";

/**
 * AlertMessage: a form-level message (saved, errors to fix, a warning) in one tag.
 *
 * Copy:  this file only
 * Needs: @heroui/react, @heroui/styles, Tailwind v4
 *
 * <AlertMessage status="success" title="Employee created" description="Ananya Sharma was added to Engineering." />
 * <AlertMessage status="danger" title="3 fields need attention" role="alert" />
 * <AlertMessage status="accent" title="Uploading…" icon={<Spinner size="sm" />} />
 *
 * status: "default" | "accent" | "success" | "warning" | "danger" (colour and icon).
 * Add role="alert" (urgent) or role="status" when the message appears after the page has loaded,
 * so screen readers announce it. Any other prop goes to HeroUI's Alert.
 */
export function AlertMessage({ status = "default", title, description, icon, children, ...props }) {
  const text = description ?? children;
  return (
    <Alert status={status} {...props}>
      {icon ? <Alert.Indicator>{icon}</Alert.Indicator> : <Alert.Indicator />}
      <Alert.Content>
        {title && <Alert.Title>{title}</Alert.Title>}
        {text && <Alert.Description>{text}</Alert.Description>}
      </Alert.Content>
    </Alert>
  );
}
