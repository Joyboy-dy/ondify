import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { LinkSimpleIcon } from "@phosphor-icons/react/ssr";
import { roleLabels, type LinkInfo } from "@ondify/shared";
import { AuthShell } from "@/components/auth-shell";
import { BrandLogo } from "@/components/brand-logo";
import { FormAlert } from "@/components/form-alert";
import { PasswordField } from "@/components/password-field";
import { PrimaryButton } from "@/components/primary-button";
import { callApi, formatDay } from "@/lib/api";
import { useSubmit } from "@/lib/use-submit";

type ValidLink = Extract<LinkInfo, { status: "valid" }>;
type UnusableStatus = Exclude<LinkInfo["status"], "valid">;

const UNUSABLE: Record<UnusableStatus, { title: string; text: string }> = {
  expired: {
    title: "Ce lien a expiré",
    text: "Demande un nouveau lien à la personne qui te l'a envoyé.",
  },
  used: {
    title: "Ce lien a déjà servi",
    text: "Si le compte est à toi, connecte-toi avec ton e-mail et ton mot de passe.",
  },
  revoked: {
    title: "Ce lien a été annulé",
    text: "Demande un nouveau lien à la personne qui te l'a envoyé.",
  },
  unknown: {
    title: "Ce lien ne marche pas",
    text: "Vérifie qu'il est complet, ou demande-en un nouveau.",
  },
};

/** Invitation, first owner account and new password: one page, chosen by the link. */
export function LinkPage({ token, info }: { token: string; info: LinkInfo }) {
  if (info.status !== "valid") {
    const { title, text } = UNUSABLE[info.status];
    return (
      <AuthShell glow="corner">
        <BrandLogo kind="symbol" className="block h-[50px]" />
        <div className="mt-8 flex flex-col gap-2">
          <h1 className="m-0 text-[28px] leading-[34px] font-medium">{title}</h1>
          <p className="m-0 text-muted">{text}</p>
        </div>
        <Link to="/connexion" className="mt-8 text-accent-text underline underline-offset-4">
          Aller à la connexion
        </Link>
      </AuthShell>
    );
  }
  return info.kind === "reset" ? (
    <ResetForm token={token} info={info} />
  ) : (
    <JoinForm token={token} info={info} />
  );
}

function JoinForm({ token, info }: { token: string; info: ValidLink }) {
  const navigate = useNavigate();
  const isOwner = info.kind === "setup";
  const { pending, error, onSubmit } = useSubmit(async (form) => {
    const result = await callApi(`/links/${encodeURIComponent(token)}`, {
      name: form.get("name"),
      email: info.email ?? form.get("email"),
      password: form.get("password"),
    });
    if (!result.ok) return result.message;
    await navigate({ to: "/" });
    return null;
  });

  return (
    <AuthShell glow="corner">
      <BrandLogo kind="symbol" className="block h-[50px]" />
      <div className="mt-8 flex flex-col gap-2">
        <p className="m-0 mb-1 text-sm font-medium text-accent-text">
          {isOwner
            ? "Premier compte · propriétaire"
            : `Invitation · accès ${roleLabels[info.role ?? "listener"].toLowerCase()}`}
        </p>
        <h1 className="m-0 text-[28px] leading-[34px] font-medium">
          {isOwner ? "Ouvre ton Ondify" : "Bienvenue sur Ondify"}
        </h1>
        <p className="m-0 text-muted">
          {isOwner
            ? "Crée le compte du propriétaire. C'est lui qui invite les autres et range la musique."
            : "On t'ouvre une bibliothèque de musique. Crée ton compte pour l'écouter, sans pub et même hors ligne."}
        </p>
      </div>
      <form
        method="post"
        onSubmit={onSubmit}
        aria-busy={pending}
        className="mt-8 flex flex-col gap-4"
      >
        <Field name="name">
          <FieldLabel>Ton nom</FieldLabel>
          <Input
            name="name"
            required
            maxLength={60}
            autoComplete="name"
            placeholder="Comment on t'appelle"
          />
          <FieldError match="valueMissing">Ton nom est requis</FieldError>
        </Field>
        <Field name="email">
          <FieldLabel>E-mail</FieldLabel>
          {info.email ? (
            <Input name="email" type="email" value={info.email} readOnly autoComplete="email" />
          ) : (
            <Input
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="toi@exemple.fr"
            />
          )}
          <FieldError match="valueMissing">L'e-mail est requis</FieldError>
          <FieldError match="typeMismatch">Cette adresse e-mail n'est pas valide</FieldError>
        </Field>
        <PasswordField autoComplete="new-password" placeholder="Choisis-en un solide" />
        <FormAlert message={error} />
        <PrimaryButton type="submit" disabled={pending} focusableWhenDisabled>
          {pending ? "Création du compte…" : "Créer mon compte"}
        </PrimaryButton>
      </form>
      <p className="mt-auto flex items-start gap-3 pt-10 text-sm leading-5 text-muted">
        <LinkSimpleIcon size={20} className="flex-none" aria-hidden="true" />
        <span>
          Ce lien sert une seule fois et expire le {formatDay(info.expiresAt)}.{" "}
          {isOwner
            ? "S'il a expiré, redémarre Ondify : un nouveau lien s'affiche dans le journal du serveur."
            : "S'il a expiré, demande-en un nouveau à la personne qui te l'a envoyé."}
        </span>
      </p>
    </AuthShell>
  );
}

function ResetForm({ token, info }: { token: string; info: ValidLink }) {
  const [done, setDone] = useState(false);
  const { pending, error, onSubmit } = useSubmit(async (form) => {
    const result = await callApi(`/links/${encodeURIComponent(token)}`, {
      password: form.get("password"),
    });
    if (!result.ok) return result.message;
    setDone(true);
    return null;
  });

  return (
    <AuthShell glow="corner">
      <BrandLogo kind="symbol" className="block h-[50px]" />
      <div className="mt-8 flex flex-col gap-2">
        <h1 className="m-0 text-[28px] leading-[34px] font-medium">
          {done ? "Mot de passe changé" : "Choisis un nouveau mot de passe"}
        </h1>
        <p className="m-0 text-muted">
          {done
            ? "Connecte-toi avec ton nouveau mot de passe."
            : `Pour le compte ${info.email ?? ""}.`}
        </p>
      </div>
      {done ? (
        <Link to="/connexion" className="mt-8 text-accent-text underline underline-offset-4">
          Aller à la connexion
        </Link>
      ) : (
        <form
          method="post"
          onSubmit={onSubmit}
          aria-busy={pending}
          className="mt-8 flex flex-col gap-4"
        >
          {info.email && (
            <input
              type="email"
              name="username"
              value={info.email}
              autoComplete="username"
              readOnly
              hidden
            />
          )}
          <PasswordField
            label="Nouveau mot de passe"
            autoComplete="new-password"
            placeholder="Choisis-en un solide"
          />
          <FormAlert message={error} />
          <PrimaryButton type="submit" disabled={pending} focusableWhenDisabled>
            {pending ? "Enregistrement…" : "Enregistrer"}
          </PrimaryButton>
        </form>
      )}
      {!done && (
        <p className="mt-auto pt-10 text-sm leading-5 text-muted">
          Ce lien sert une seule fois et expire le {formatDay(info.expiresAt)}. Tes autres appareils
          seront déconnectés.
        </p>
      )}
    </AuthShell>
  );
}
