import { Module } from "@nestjs/common";
import { ChatController } from "./chat/chat.controller.js";

@Module({ controllers: [ChatController] })
export class AppModule {}
