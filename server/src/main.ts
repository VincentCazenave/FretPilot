import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";

const app = await NestFactory.create(AppModule, { cors: true });
const port = Number(process.env.PORT ?? 3000);
await app.listen(port);
console.log(`FretPilot API sur http://localhost:${port} (mode ${process.env.FRETPILOT_MODE === "demo" ? "démo" : "live"})`);
