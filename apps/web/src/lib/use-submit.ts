import { useState, type FormEvent } from "react";

/** Pending flag and server error of a form whose submit calls the API (null = success). */
export function useSubmit(action: (form: FormData) => Promise<string | null>) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    const message = await action(new FormData(event.currentTarget));
    setError(message);
    setPending(false);
  };
  return { pending, error, onSubmit };
}
