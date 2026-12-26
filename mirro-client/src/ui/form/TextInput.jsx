import { useState } from "react";
import { Button, Description, FieldError, Input, InputGroup, Label, TextField } from "@heroui/react";
import { Eye, EyeOff } from "lucide-react";

/**
 * TextInput: single-line text field with label, helper text, error and optional add-ons.
 * type="password" gets a show/hide button automatically.
 *
 * Copy:  this file only
 * Needs: @heroui/react, @heroui/styles, lucide-react, Tailwind v4
 *
 * <TextInput name="email" type="email" label="Work email" placeholder="ananya@acme.com" isRequired />
 * <TextInput name="site" label="Website" startContent="https://" />
 * <TextInput name="password" type="password" label="Password" validate={(v) => v.length < 8 ? "Too short" : null} />
 *
 * Any other prop goes to HeroUI's TextField (value, defaultValue, onChange, validate, maxLength, isDisabled…).
 */
export function TextInput({
  label,
  description,
  placeholder,
  errorMessage,
  startContent,
  endContent,
  type = "text",
  ...props
}) {
  const [visible, setVisible] = useState(false);
  const isPassword = type === "password";
  const grouped = startContent || endContent || isPassword;

  return (
    <TextField type={isPassword && visible ? "text" : type} {...props}>
      {label && <Label>{label}</Label>}
      {grouped ? (
        <InputGroup>
          {startContent && <InputGroup.Prefix>{startContent}</InputGroup.Prefix>}
          <InputGroup.Input placeholder={placeholder} />
          {(endContent || isPassword) && (
            <InputGroup.Suffix>
              {endContent}
              {isPassword && (
                <Button
                  isIconOnly
                  size="sm"
                  variant="ghost"
                  aria-label={visible ? "Hide password" : "Show password"}
                  onPress={() => setVisible((v) => !v)}
                >
                  {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </Button>
              )}
            </InputGroup.Suffix>
          )}
        </InputGroup>
      ) : (
        <Input placeholder={placeholder} />
      )}
      {description && <Description>{description}</Description>}
      <FieldError>{errorMessage}</FieldError>
    </TextField>
  );
}