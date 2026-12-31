import { beforeAll, describe, expect, it } from "vitest";
import { signUp } from "./auth";
import { db } from "./db";
import { listEvents } from "./events";
import { approveOrganisation, organisationsFor, pendingOrganisers, platformAdmin, startOrganisation } from "./organisations";
import { EventNotOnSaleError, holdSeats, pickBest, seatMap } from "./seats";
import { seedDemo } from "./seed";

let fanId: string;
let eventId: string;

beforeAll(async () => {
  const s = await seedDemo();
  fanId = s.fan.id;
  eventId = s.events[0]!.id;
});

describe("organiser sign-up", () => {
  it("anyone can start an organiser account; nothing sells until SeatSense approves it", async () => {
    const u = await signUp({ email: "lena@harborhall.example", name: "Lena Park", password: "a long password 1" });
    await expect(startOrganisation(u.id, { name: "H", about: "x" })).rejects.toThrow("organisation's name");
    await expect(startOrganisation(u.id, { name: "Harbor Hall", about: "" })).rejects.toThrow("Tell us");
    const org = await startOrganisation(u.id, { name: "Harbor Hall", website: "harborhall.example", about: "Comedy twice a month." });
    expect(org).toMatchObject({ website: "https://harborhall.example/", approvedAt: null });
    expect(await organisationsFor(u.id)).toEqual([{ id: org.id, name: "Harbor Hall", role: "ADMIN", approved: false }]);
    await expect(startOrganisation(u.id, { name: "Second", about: "More." })).rejects.toThrow("already have");
    expect((await pendingOrganisers()).map((o) => o.id)).toEqual([org.id]);

    // Move a seeded event to the new organiser to see it held back from sale.
    await db().event.update({ where: { id: eventId }, data: { organisationId: org.id } });
    expect((await listEvents()).some((e) => e.id === eventId)).toBe(false);
    const seats = pickBest(await seatMap(eventId), 1)!.seatIds;
    await expect(holdSeats({ userId: fanId, eventId, eventSeatIds: seats })).rejects.toBeInstanceOf(EventNotOnSaleError);

    expect(await approveOrganisation(org.id)).toBe(true);
    expect(await approveOrganisation(org.id)).toBe(false);
    expect((await listEvents()).some((e) => e.id === eventId)).toBe(true);
    expect((await holdSeats({ userId: fanId, eventId, eventSeatIds: seats })).status).toBe("ACTIVE");
    expect(await pendingOrganisers()).toEqual([]);
  });

  it("SeatSense admins are the emails in PLATFORM_ADMIN_EMAILS", () => {
    process.env["PLATFORM_ADMIN_EMAILS"] = "ops@nexl.example, Muhammad@Nexl.example";
    expect(platformAdmin("muhammad@nexl.example")).toBe(true);
    expect(platformAdmin("lena@harborhall.example")).toBe(false);
    expect(platformAdmin(null)).toBe(false);
    delete process.env["PLATFORM_ADMIN_EMAILS"];
    expect(platformAdmin("ops@nexl.example")).toBe(false);
  });
});
