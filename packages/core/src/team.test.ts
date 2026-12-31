import { beforeAll, describe, expect, it } from "vitest";
import { signUp, signUpAndSignIn, viewerFromToken } from "./auth";
import { acceptInvite, inviteByToken, inviteMember, removeMember, revokeInvite, teamFor } from "./team";
import { seedDemo } from "./seed";

let orgId: string;
let adminId: string;

beforeAll(async () => {
  const s = await seedDemo();
  orgId = s.org.id;
  adminId = s.organiser.id;
});
const tokenOf = (link: string) => link.split("/invite/")[1]!;

describe("organiser teams", () => {
  it("an admin invites staff by email; only that email can accept, once", async () => {
    const { link, emailed } = await inviteMember(orgId, adminId, " Door@Example.com ", "STAFF");
    expect(emailed).toBe(false); // no email provider in tests: the page shows the link instead
    expect((await teamFor(orgId)).invites).toEqual([expect.objectContaining({ email: "door@example.com", role: "STAFF" })]);

    const stranger = await signUp({ email: "someone@example.com", name: "Someone", password: "a long password 1" });
    await expect(acceptInvite(tokenOf(link), stranger.id)).rejects.toThrow("This invite is for door@example.com");
    await expect(inviteMember(orgId, stranger.id, "x@example.com", "ADMIN")).rejects.toThrow("Only admins");

    const token = await signUpAndSignIn({ email: "door@example.com", name: "Dee Door", password: "a long password 1" });
    const door = (await viewerFromToken(token))!;
    expect((await acceptInvite(tokenOf(link), door.userId)).id).toBe(orgId);
    const after = (await viewerFromToken(token))!;
    expect(after.organisationIds).toEqual([orgId]);
    expect(after.adminOrgIds).toEqual([]); // staff, not admin
    await expect(acceptInvite(tokenOf(link), door.userId)).rejects.toThrow(/expired or was already used/);
    await expect(inviteMember(orgId, adminId, "door@example.com", "STAFF")).rejects.toThrow("already on the team");
    await expect(inviteMember(orgId, door.userId, "x@example.com", "STAFF")).rejects.toThrow("Only admins");
  });

  it("a new invite replaces the old one, invites can be revoked, and the last admin can't be removed", async () => {
    const first = await inviteMember(orgId, adminId, "pat@example.com", "STAFF");
    const second = await inviteMember(orgId, adminId, "pat@example.com", "ADMIN");
    expect(await inviteByToken(tokenOf(first.link))).toBeNull();
    const inv = (await teamFor(orgId)).invites.find((i) => i.email === "pat@example.com")!;
    expect(inv.role).toBe("ADMIN");
    await revokeInvite(orgId, adminId, inv.id);
    expect(await inviteByToken(tokenOf(second.link))).toBeNull();

    await expect(removeMember(orgId, adminId, adminId)).rejects.toThrow("only admin");
    const door = (await teamFor(orgId)).members.find((m) => m.email === "door@example.com")!;
    await removeMember(orgId, adminId, door.userId);
    expect((await teamFor(orgId)).members.map((m) => m.email)).toEqual(["organiser@seatsense.demo"]);
  });

  it("invites run out after 7 days", async () => {
    const { link } = await inviteMember(orgId, adminId, "late@example.com", "STAFF");
    expect(await inviteByToken(tokenOf(link), new Date(Date.now() + 8 * 864e5))).toBeNull();
  });
});
