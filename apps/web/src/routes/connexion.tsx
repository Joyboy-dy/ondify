import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { LockSimpleIcon } from "@phosphor-icons/react/ssr";
import { AuthShell } from "@/components/auth-shell";
import { BrandLogo } from "@/components/brand-logo";
import { FormAlert } from "@/components/form-alert";
import { PasswordField } from "@/components/password-field";
import { PrimaryButton } from "@/components/primary-button";
import { safeRedirect, signIn } from "@/lib/api";
import { useSubmit } from "@/lib/use-submit";
import { leaveIfSignedIn } from "@/features/auth/leave-if-signed-in";

export const Route = createFileRoute("/connexion")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } =>
    typeof search.redirect === "string" ? { redirect: search.redirect } : {},
  beforeLoad: ({ search }) => leaveIfSignedIn(safeRedirect(search.redirect)),
  head: () => ({ meta: [{ title: "Connexion · Ondify" }] }),
  component: SignInPage,
});

/** The latest covers of the catalogue, over the colours shown while there are none. */
const SHOWCASE = [
  { tone: "c1", left: "left-0" },
  { tone: "c4", left: "left-21" },
  { tone: "c2", left: "left-42" },
];

function SignInPage() {
  const { redirect: next } = Route.useSearch();
  const navigate = useNavigate();
  const { pending, error, onSubmit } = useSubmit(async (form) => {
    const message = await signIn(String(form.get("email")), String(form.get("password")));
    if (message) return message;
    await navigate({ href: safeRedirect(next) });
    return null;
  });

  return (
    <AuthShell>
      <BrandLogo className="block h-10 w-[110px]" />
      <div aria-hidden="true" className="relative mt-10 h-28">
        {SHOWCASE.map(({ tone, left }, slot) => (
          <div
            key={slot}
            className={`cv ${tone} absolute top-0 ${left} size-28 overflow-hidden rounded-xl shadow-[0_12px_32px_rgb(0_0_0/0.45)]`}
          >
            {/* Without a cover in this slot the image stays empty (no alt) and the colour shows. */}
            <img src={`/api/showcase/${slot}`} alt="" className="size-full object-cover" />
          </div>
        ))}
      </div>
      <div className="mt-8 flex flex-col gap-2">
        <h1 className="m-0 text-[28px] leading-[34px] font-medium">Ta musique, et rien d'autre</h1>
        <p className="m-0 text-muted">Connecte-toi pour la retrouver, même hors ligne.</p>
      </div>
      {/* post: a submit before the page is interactive must never put the password in the URL */}
      <form
        method="post"
        onSubmit={onSubmit}
        aria-busy={pending}
        className="mt-8 flex flex-col gap-4"
      >
        <Field name="email">
          <FieldLabel>E-mail</FieldLabel>
          <Input
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="toi@exemple.fr"
          />
          <FieldError match="valueMissing">L'e-mail est requis</FieldError>
          <FieldError match="typeMismatch">Cette adresse e-mail n'est pas valide</FieldError>
        </Field>
        <PasswordField />
        <FormAlert message={error} />
        <PrimaryButton type="submit" disabled={pending} focusableWhenDisabled>
          {pending ? "Connexion…" : "Se connecter"}
        </PrimaryButton>
      </form>
      <p className="mt-auto flex items-start gap-3 pt-10 text-sm leading-5 text-muted">
        <LockSimpleIcon size={20} className="flex-none" aria-hidden="true" />
        <span>
          Pas encore de compte ? Ondify s'ouvre seulement sur invitation. Demande un lien à la
          personne qui gère l'appli.
        </span>
      </p>
    </AuthShell>
  );
}
