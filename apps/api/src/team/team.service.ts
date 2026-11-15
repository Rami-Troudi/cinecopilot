import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { Prisma, type TeamRole } from "@prisma/client";
import { PrismaService } from "../prisma.service";

const derive = promisify(scrypt);
const sessionAge = 8 * 60 * 60_000;
const idleAge = 60 * 60_000;
const invitationAge = 7 * 24 * 60 * 60_000;
const windowMs = 15 * 60_000;
const tokenPattern = /^[a-zA-Z0-9_-]{43}$/;
const publicAccount = { id: true, name: true, email: true } as const;
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const token = () => randomBytes(32).toString("base64url");
type Input = Record<string, unknown>;

function str(
  input: unknown,
  name: string,
  min: number,
  max: number,
  trim = true,
) {
  const value = typeof input === "string" ? (trim ? input.trim() : input) : "";
  if (value.length < min || value.length > max) {
    throw new BadRequestException(`Le champ « ${name} » est invalide.`);
  }
  return value;
}
function email(raw: unknown) {
  const value = str(raw, "e-mail", 3, 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    throw new BadRequestException("Adresse e-mail invalide.");
  }
  return value;
}
function password(raw: unknown) {
  return str(raw, "mot de passe", 12, 128, false);
}
function isConflict(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    ["P2002", "P2034"].includes(error.code)
  );
}
async function secretHash(secret: string) {
  const salt = randomBytes(16).toString("hex");
  const key = (await derive(secret, salt, 64)) as Buffer;
  return salt + "." + key.toString("hex");
}
async function verifySecret(secret: string, stored?: string) {
  const [salt, hash] = stored?.split(".") ?? ["0".repeat(32), "0".repeat(128)];
  const digest = (await derive(secret, salt, 64)) as Buffer;
  const equal = timingSafeEqual(digest, Buffer.from(hash, "hex"));
  return Boolean(stored) && equal;
}

@Injectable()
export class TeamService {
  private readonly attempts = new Map<
    string,
    { count: number; until: number }
  >();

  constructor(private readonly db: PrismaService) {}

  private attempt(address: string) {
    const now = Date.now();
    for (const [key, value] of this.attempts)
      if (value.until <= now) this.attempts.delete(key);
    const item = this.attempts.get(address);
    if ((item?.count ?? 0) >= 8 || this.attempts.size >= 2048) {
      throw new HttpException(
        "Trop de tentatives. Réessayez dans quinze minutes.",
        429,
      );
    }
    this.attempts.set(address, {
      count: (item?.count ?? 0) + 1,
      until: item?.until ?? now + windowMs,
    });
  }

  private async session(raw?: string) {
    if (!raw || !tokenPattern.test(raw)) return null;
    const now = new Date();
    const session = await this.db.teamSession.findUnique({
      where: { tokenHash: digest(raw) },
      include: { user: { select: publicAccount } },
    });
    if (
      !session ||
      session.expiresAt <= now ||
      now.getTime() - session.lastUsedAt.getTime() >= idleAge
    )
      return null;
    if (now.getTime() - session.lastUsedAt.getTime() > 60_000) {
      await this.db.teamSession.updateMany({
        where: { tokenHash: session.tokenHash, lastUsedAt: session.lastUsedAt },
        data: { lastUsedAt: now },
      });
    }
    return session.user;
  }

  private async requireUser(raw?: string) {
    const user = await this.session(raw);
    if (!user)
      throw new UnauthorizedException("Connectez-vous à votre équipe.");
    return user;
  }

  private async issue(user: { id: string; name: string; email: string }) {
    const value = token();
    const now = new Date();
    await this.db.teamSession.deleteMany({
      where: {
        userId: user.id,
        OR: [
          { expiresAt: { lte: now } },
          { lastUsedAt: { lte: new Date(now.getTime() - idleAge) } },
        ],
      },
    });
    await this.db.teamSession.create({
      data: {
        tokenHash: digest(value),
        userId: user.id,
        expiresAt: new Date(now.getTime() + sessionAge),
        lastUsedAt: now,
      },
    });
    return { user, token: value };
  }

  async status(raw?: string) {
    const [initialized, user] = await Promise.all([
      this.db.teamSettings.count(),
      this.session(raw),
    ]);
    const projects = user
      ? await this.db.teamMembership.findMany({
          where: { userId: user.id },
          include: { project: true },
          orderBy: { project: { title: "asc" } },
        })
      : [];
    return {
      initialized: Boolean(initialized),
      user,
      projects: projects.map(({ project, role }) => ({ ...project, role })),
    };
  }

  async bootstrap(input: Input) {
    if (await this.db.teamSettings.count())
      throw new ConflictException("Le premier compte a déjà été créé.");
    const address = email(input.email);
    const name = str(input.name, "nom", 2, 100);
    const hash = await secretHash(password(input.password));
    let user;
    try {
      user = await this.db.$transaction(async (tx) => {
        await tx.teamSettings.create({ data: { id: "local" } });
        return tx.teamUser.create({
          data: { name, email: address, secretHash: hash },
          select: publicAccount,
        });
      });
    } catch (error) {
      if (isConflict(error))
        throw new ConflictException("Le premier compte a déjà été créé.");
      throw error;
    }
    return this.issue(user);
  }

  async login(input: Input) {
    const address = email(input.email);
    const secret = password(input.password);
    this.attempt(address);
    const user = await this.db.teamUser.findUnique({
      where: { email: address },
    });
    if (!(await verifySecret(secret, user?.secretHash)) || !user) {
      throw new UnauthorizedException("Identifiants incorrects.");
    }
    this.attempts.delete(address);
    return this.issue({ id: user.id, name: user.name, email: user.email });
  }

  async logout(raw?: string) {
    if (raw && tokenPattern.test(raw))
      await this.db.teamSession.deleteMany({
        where: { tokenHash: digest(raw) },
      });
  }

  async createProject(raw: string | undefined, input: Input) {
    const user = await this.requireUser(raw);
    return this.db.teamProject.create({
      data: {
        title: str(input.title, "titre", 2, 160),
        notes: str(input.notes, "notes", 0, 16_000),
        members: { create: { userId: user.id, role: "OWNER" } },
      },
    });
  }

  private async membership(
    raw: string | undefined,
    projectId: string,
    allowed?: TeamRole[],
  ) {
    const user = await this.requireUser(raw);
    const member = await this.db.teamMembership.findUnique({
      where: { projectId_userId: { projectId, userId: user.id } },
    });
    if (!member) throw new NotFoundException("Projet d’équipe introuvable.");
    if (allowed && !allowed.includes(member.role))
      throw new ForbiddenException("Accès insuffisant pour cette action.");
    return member;
  }

  async getProject(raw: string | undefined, projectId: string) {
    const member = await this.membership(raw, projectId);
    const project = await this.db.teamProject.findUnique({
      where: { id: projectId },
      include: {
        members: { include: { user: { select: publicAccount } } },
      },
    });
    if (!project) throw new NotFoundException("Projet d’équipe introuvable.");
    const { members, ...details } = project;
    const invitations =
      member.role === "OWNER"
        ? await this.db.teamInvitation.findMany({
            where: {
              projectId,
              acceptedAt: null,
              expiresAt: { gt: new Date() },
            },
            select: { email: true, role: true, expiresAt: true },
          })
        : [];
    return {
      ...details,
      role: member.role,
      members: members.map(({ user, role }) => ({ ...user, role })),
      invitations,
    };
  }

  async editProject(raw: string | undefined, projectId: string, input: Input) {
    const member = await this.membership(raw, projectId, ["OWNER", "EDITOR"]);
    const { revision } = input;
    if (
      typeof revision !== "number" ||
      !Number.isSafeInteger(revision) ||
      revision < 0
    ) {
      throw new BadRequestException("Version du dossier invalide.");
    }
    const updated = await this.db.teamProject.updateMany({
      where: {
        id: projectId,
        revision,
        members: {
          some: { userId: member.userId, role: { in: ["OWNER", "EDITOR"] } },
        },
      },
      data: {
        title: str(input.title, "titre", 2, 160),
        notes: str(input.notes, "notes", 0, 16_000),
        revision: { increment: 1 },
      },
    });
    if (!updated.count)
      throw new ConflictException(
        "Le dossier a changé. Rechargez sa dernière version.",
      );
    return this.getProject(raw, projectId);
  }

  async invite(raw: string | undefined, projectId: string, input: Input) {
    await this.membership(raw, projectId, ["OWNER"]);
    const address = email(input.email);
    const role = input.role;
    if (role !== "EDITOR" && role !== "READER")
      throw new BadRequestException("Rôle indisponible.");
    const exists = await this.db.teamMembership.findFirst({
      where: { projectId, user: { email: address } },
    });
    if (exists)
      throw new ConflictException(
        "Cette personne fait déjà partie de l’équipe.",
      );
    const code = token();
    const data = {
      codeHash: digest(code),
      role,
      expiresAt: new Date(Date.now() + invitationAge),
      acceptedAt: null,
    } as const;
    await this.db.teamInvitation.upsert({
      where: { projectId_email: { projectId, email: address } },
      create: { projectId, email: address, ...data },
      update: data,
    });
    return { code, email: address, expiresAt: data.expiresAt };
  }

  async accept(input: Input) {
    const code = str(input.code, "code", 43, 43);
    if (!tokenPattern.test(code))
      throw new BadRequestException("Code d’invitation invalide.");
    const address = email(input.email);
    const invite = await this.db.teamInvitation.findUnique({
      where: { codeHash: digest(code) },
    });
    const unavailable = () =>
      new NotFoundException("Invitation expirée, utilisée ou indisponible.");
    if (
      !invite ||
      invite.email !== address ||
      invite.acceptedAt ||
      invite.expiresAt <= new Date()
    )
      throw unavailable();
    const secret = password(input.password);
    this.attempt(address);
    const existing = await this.db.teamUser.findUnique({
      where: { email: address },
    });
    if (existing && !(await verifySecret(secret, existing.secretHash)))
      throw new UnauthorizedException("Identifiants incorrects.");
    const newData = existing
      ? null
      : {
          email: address,
          name: str(input.name, "nom", 2, 100),
          secretHash: await secretHash(secret),
        };
    let user;
    try {
      user = await this.db.$transaction(async (tx) => {
        const now = new Date();
        const claim = await tx.teamInvitation.updateMany({
          where: {
            id: invite.id,
            codeHash: invite.codeHash,
            acceptedAt: null,
            expiresAt: { gt: now },
          },
          data: { acceptedAt: now },
        });
        if (!claim.count) throw unavailable();
        const account =
          existing ?? (await tx.teamUser.create({ data: newData! }));
        await tx.teamMembership.create({
          data: {
            projectId: invite.projectId,
            userId: account.id,
            role: invite.role,
          },
        });
        return { id: account.id, name: account.name, email: account.email };
      });
    } catch (error) {
      if (isConflict(error)) throw unavailable();
      throw error;
    }
    this.attempts.delete(address);
    return this.issue(user);
  }

  async removeMember(
    raw: string | undefined,
    projectId: string,
    userId: string,
  ) {
    await this.membership(raw, projectId, ["OWNER"]);
    const removed = await this.db.teamMembership.deleteMany({
      where: { projectId, userId, role: { not: "OWNER" } },
    });
    if (!removed.count)
      throw new NotFoundException("Membre modifiable introuvable.");
  }
}
