import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Param,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import type { IncomingMessage, ServerResponse } from "node:http";
import { TeamService } from "./team.service";

const cookie = "agora_team";
const loopback = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;

@Controller("team")
export class TeamController {
  constructor(private readonly team: TeamService) {}

  @Post(":action")
  async handle(
    @Req() request: IncomingMessage,
    @Res({ passthrough: true }) response: ServerResponse,
    @Param("action") action: string,
    @Body() raw: unknown,
  ) {
    const peer = request.socket.remoteAddress;
    if (
      !peer ||
      !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(peer) ||
      !loopback.test(request.headers.host ?? "") ||
      request.headers.origin
    ) {
      throw new ForbiddenException("Utilisez le portail local Agora.");
    }
    response.setHeader("Cache-Control", "no-store");
    if (
      !raw ||
      typeof raw !== "object" ||
      Array.isArray(raw) ||
      request.headers["content-type"]?.split(";")[0] !== "application/json"
    ) {
      throw new BadRequestException("Requête invalide.");
    }
    const body = raw as Record<string, unknown>;
    const session = request.headers.cookie
      ?.split(/;\s*/)
      .find((part) => part.startsWith(cookie + "="))
      ?.slice(cookie.length + 1);
    const id = (name: string) =>
      typeof body[name] === "string" && /^[a-z0-9-]{1,80}$/i.test(body[name])
        ? body[name]
        : "";
    if (action === "status") return this.team.status(session);
    if (action === "logout") {
      await this.team.logout(session);
      response.setHeader(
        "Set-Cookie",
        cookie + "=; Max-Age=0; Path=/api/team; HttpOnly; SameSite=Strict",
      );
      return { ok: true };
    }
    if (action === "bootstrap" || action === "login" || action === "accept") {
      const result = await this.team[action](body);
      response.setHeader(
        "Set-Cookie",
        cookie +
          "=" +
          result.token +
          "; Max-Age=28800; Path=/api/team; HttpOnly; SameSite=Strict",
      );
      return { user: result.user };
    }
    if (action === "create-project")
      return this.team.createProject(session, body);
    if (action === "project")
      return this.team.getProject(session, id("projectId"));
    if (action === "edit-project")
      return this.team.editProject(session, id("projectId"), body);
    if (action === "invite")
      return this.team.invite(session, id("projectId"), body);
    if (action === "remove-member") {
      await this.team.removeMember(session, id("projectId"), id("userId"));
      return { ok: true };
    }
    throw new BadRequestException("Action d’équipe inconnue.");
  }
}
