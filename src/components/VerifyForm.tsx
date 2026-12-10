// License lookup form: plain GET to /verify?n=…, so it works without JavaScript.
export function VerifyForm({ defaultValue = "" }: { defaultValue?: string }) {
  return (
    <form action="/verify" method="get" className="verify-form" role="search">
      <label className="sr-only" htmlFor="verify-n">License certificate number</label>
      <input id="verify-n" className="input" name="n" defaultValue={defaultValue} placeholder="SRL-XXXX-XXXX-XXXX" autoComplete="off" spellCheck={false} autoCapitalize="characters" required />
      <button className="btn btn-teal" type="submit">Verify</button>
    </form>
  );
}
