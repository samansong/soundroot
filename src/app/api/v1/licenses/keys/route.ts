import { route } from "@/server/api";
import { publicSigningKeys } from "@/server/modules/certificates";

// Public keys used to sign license certificates (Ed25519, SPKI PEM). Old keys stay listed so old certificates verify.
export const GET = route(() => ({ keys: publicSigningKeys() }));
