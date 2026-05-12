import { PublicKey } from "@solana/web3.js";
import { z } from "zod";

export const bindSubjectIdentityBodySchema = z.object({
  wallet_address: z.string().min(32).max(64),
  sns_domain: z.string().min(3).max(200),
});

export type BindSubjectIdentityBody = z.infer<typeof bindSubjectIdentityBodySchema>;

export function isValidSolanaAddress(address: string): boolean {
  try {
    const pk = new PublicKey(address.trim());
    return Boolean(pk);
  } catch {
    return false;
  }
}
