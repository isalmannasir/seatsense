import { seedDemo, DEMO_FAN, DEMO_ORGANISER, DEMO_PASSWORD } from "../src/seed";

const { events } = await seedDemo();
console.log(`Seeded ${events.length} events. Fan: ${DEMO_FAN.email} · Organiser: ${DEMO_ORGANISER.email} · Password: ${DEMO_PASSWORD}`);
process.exit(0);
