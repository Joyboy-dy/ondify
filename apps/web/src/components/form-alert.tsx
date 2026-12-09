/** A server error, read out when it appears; the empty region stays mounted but takes no room. */
export function FormAlert({ message }: { message: string | null }) {
  return (
    <p role="alert" className={message ? "m-0 text-sm leading-5 text-danger" : "sr-only"}>
      {message}
    </p>
  );
}
