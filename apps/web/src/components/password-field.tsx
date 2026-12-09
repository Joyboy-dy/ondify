import { Field, FieldDescription, FieldError, FieldLabel } from "@ui-sdk/react/field";
import {
  PasswordInput,
  PasswordInputControl,
  PasswordInputToggle,
} from "@ui-sdk/react/password-input";
import { EyeIcon, EyeSlashIcon } from "@phosphor-icons/react/ssr";
import { PASSWORD_MAX, PASSWORD_MIN } from "@ondify/shared";

/** A new password carries the server's length rule; a sign-in password only needs a value. */
export function PasswordField({
  label = "Mot de passe",
  autoComplete = "current-password",
  placeholder,
}: {
  label?: string;
  autoComplete?: "current-password" | "new-password";
  placeholder?: string;
}) {
  const isNew = autoComplete === "new-password";
  return (
    <Field name="password">
      <FieldLabel>{label}</FieldLabel>
      <PasswordInput name="password" required autoComplete={autoComplete}>
        <PasswordInputControl
          placeholder={placeholder}
          minLength={isNew ? PASSWORD_MIN : undefined}
          maxLength={isNew ? PASSWORD_MAX : undefined}
        />
        <PasswordInputToggle aria-label="Afficher le mot de passe">
          {(state) =>
            state.visible ? (
              <EyeSlashIcon size={20} aria-hidden="true" />
            ) : (
              <EyeIcon size={20} aria-hidden="true" />
            )
          }
        </PasswordInputToggle>
      </PasswordInput>
      {isNew && <FieldDescription>Au moins {PASSWORD_MIN} caractères</FieldDescription>}
      <FieldError match="valueMissing">Le mot de passe est requis</FieldError>
      <FieldError match="tooShort">
        Le mot de passe doit faire au moins {PASSWORD_MIN} caractères
      </FieldError>
    </Field>
  );
}
