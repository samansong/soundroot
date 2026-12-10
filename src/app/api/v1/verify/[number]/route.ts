import { route } from "@/server/api";
import { certificateRecord, verifyCertificate } from "@/server/modules/certificates";

// Public: look up a license certificate. Includes the exact signed bytes so anyone can check the signature offline
// against the public key at /api/v1/licenses/keys.
export const GET = route<{ number: string }>(({ params }) => {
  const result = verifyCertificate(params.number);
  if (!result.found) return Response.json(result, { status: 404 });
  return { ...result, record: certificateRecord(params.number) };
}, { limit: 30 });
