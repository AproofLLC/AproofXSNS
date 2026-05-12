import { describe, expect, it } from "vitest";
import { Keypair } from "@solana/web3.js";
import { openPgliteMemory } from "../db/pglite.js";
import { buildServer } from "./server.js";
import { DEMO_SUBJECT_RAIL_ORDER } from "./sandbox-scenario-runner.js";

describe("identity HTTP routes", () => {
  it(
    "GET /subjects/:id/identity and GET /identity/overview return identity metadata",
    async () => {
    const { client, db } = await openPgliteMemory();
    const app = buildServer(db);
    try {
      const email = `id-routes-${Date.now()}@aproof.test`;
      let r = await app.inject({
        method: "POST",
        url: "/auth/sign-up",
        headers: { "content-type": "application/json" },
        payload: {
          email,
          password: "secure_password_1",
          organization_name: "Identity Routes Org",
        },
      });
      expect(r.statusCode).toBe(201);
      const setCookie = r.headers["set-cookie"];
      const cookieStr = Array.isArray(setCookie) ? setCookie[0] : setCookie;
      const sessionCookie = cookieStr!.split(";")[0];

      r = await app.inject({
        method: "POST",
        url: "/subjects",
        headers: { cookie: sessionCookie, "content-type": "application/json" },
        payload: { subject_type: "agent" },
      });
      expect(r.statusCode).toBe(201);
      const subjectId = JSON.parse(r.payload).subject_id as string;

      r = await app.inject({
        method: "GET",
        url: `/subjects/${subjectId}/identity`,
        headers: { cookie: sessionCookie },
      });
      expect(r.statusCode).toBe(200);
      const id = JSON.parse(r.payload) as Record<string, unknown>;
      expect(id.subject_id).toBe(subjectId);
      expect(id.subject_type).toBe("agent");
      expect(id.identity_type).toBe("agent_identity");
      expect(id.sns_domain).toBe("qvac-agent.sol");
      expect(id.identity_status).toBe("unverified");

      r = await app.inject({
        method: "GET",
        url: "/identity/overview",
        headers: { cookie: sessionCookie },
      });
      expect(r.statusCode).toBe(200);
      const ov = JSON.parse(r.payload) as { items: unknown[] };
      expect(ov.items).toHaveLength(1);
    } finally {
      await app.close();
      await client.close();
    }
    },
    60_000,
  );

  it(
    "GET /identity/overview returns one row per subject (five rails)",
    async () => {
    const { client, db } = await openPgliteMemory();
    const app = buildServer(db);
    try {
      const email = `id-five-${Date.now()}@aproof.test`;
      let r = await app.inject({
        method: "POST",
        url: "/auth/sign-up",
        headers: { "content-type": "application/json" },
        payload: {
          email,
          password: "secure_password_1",
          organization_name: "Five Rail Org",
        },
      });
      expect(r.statusCode).toBe(201);
      const setCookie = r.headers["set-cookie"];
      const cookieStr = Array.isArray(setCookie) ? setCookie[0] : setCookie;
      const sessionCookie = cookieStr!.split(";")[0];

      for (const rail of DEMO_SUBJECT_RAIL_ORDER) {
        r = await app.inject({
          method: "POST",
          url: "/subjects",
          headers: { cookie: sessionCookie, "content-type": "application/json" },
          payload: { subject_type: rail },
        });
        expect(r.statusCode).toBe(201);
      }

      r = await app.inject({
        method: "GET",
        url: "/identity/overview",
        headers: { cookie: sessionCookie },
      });
      expect(r.statusCode).toBe(200);
      const ov = JSON.parse(r.payload) as { items: { subject_type: string }[] };
      expect(ov.items).toHaveLength(5);
      const types = new Set(ov.items.map((i) => i.subject_type));
      expect(types.size).toBe(5);
    } finally {
      await app.close();
      await client.close();
    }
    },
    60_000,
  );

  it(
    "POST /subjects/:id/identity/bind updates wallet and sns",
    async () => {
    const { client, db } = await openPgliteMemory();
    const app = buildServer(db);
    try {
      const email = `id-bind-${Date.now()}@aproof.test`;
      let r = await app.inject({
        method: "POST",
        url: "/auth/sign-up",
        headers: { "content-type": "application/json" },
        payload: {
          email,
          password: "secure_password_1",
          organization_name: "Bind Org",
        },
      });
      expect(r.statusCode).toBe(201);
      const setCookie = r.headers["set-cookie"];
      const cookieStr = Array.isArray(setCookie) ? setCookie[0] : setCookie;
      const sessionCookie = cookieStr!.split(";")[0];

      r = await app.inject({
        method: "POST",
        url: "/subjects",
        headers: { cookie: sessionCookie, "content-type": "application/json" },
        payload: { subject_type: "model" },
      });
      const subjectId = JSON.parse(r.payload).subject_id as string;
      const kp = Keypair.generate();

      r = await app.inject({
        method: "POST",
        url: `/subjects/${subjectId}/identity/bind`,
        headers: { cookie: sessionCookie, "content-type": "application/json" },
        payload: {
          wallet_address: kp.publicKey.toBase58(),
          sns_domain: "custom-model.sol",
        },
      });
      expect(r.statusCode).toBe(200);
      const body = JSON.parse(r.payload) as { wallet_address: string; sns_domain: string };
      expect(body.wallet_address).toBe(kp.publicKey.toBase58());
      expect(body.sns_domain).toBe("custom-model.sol");
    } finally {
      await app.close();
      await client.close();
    }
    },
    60_000,
  );
});
