import { describe, expect, it } from "vitest";
import { Keypair } from "@solana/web3.js";
import { resolveSolDomain } from "./snsIdentity.js";

describe("resolveSolDomain", () => {
  it("uses demo-static when SNS_RESOLUTION_MODE is demo (default)", async () => {
    const r = await resolveSolDomain("aproof-agent.sol", { SNS_RESOLUTION_MODE: "demo" });
    expect(r.resolved).toBe(true);
    expect(r.source).toBe("demo-static");
    expect(r.ownerAddress).toMatch(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
  });

  it("returns unresolved in sdk mode without configured owner (no fake mainnet claim)", async () => {
    const r = await resolveSolDomain("some.sol", {
      SNS_RESOLUTION_MODE: "sdk",
      SNS_RESOLVED_OWNER_ADDRESS: "",
    });
    expect(r.resolved).toBe(false);
    expect(r.source).toBe("unresolved");
    expect(r.ownerAddress).toBeNull();
  });

  it("uses sns-sdk when owner env is set", async () => {
    const pk = Keypair.generate().publicKey.toBase58();
    const r = await resolveSolDomain("owned.sol", {
      SNS_RESOLUTION_MODE: "sdk",
      SNS_RESOLVED_OWNER_ADDRESS: pk,
    });
    expect(r.resolved).toBe(true);
    expect(r.source).toBe("sns-sdk");
    expect(r.ownerAddress).toBe(pk);
  });
});
