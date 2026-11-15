const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtemp, rm } = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { PrismaClient } = require("@prisma/client");
const { TeamService } = require("../dist/team/team.service.js");

const owner = { name: "Productrice locale", email: "producer@example.org", password: "A long producer passphrase" };
const editor = { name: "Scouting teammate", email: "scout@example.org", password: "A long scouting passphrase" };

test("enregistre un projet d’équipe, limite les invitations et retire l’accès", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "agora-team-"));
  const database = "file:" + path.join(dir, "team.sqlite").replaceAll("\\", "/");
  const client = new PrismaClient({ datasourceUrl: database });
  try {
    execFileSync(process.execPath, ["scripts/prisma.cjs", "migrate", "deploy"], {
      cwd: path.join(__dirname, ".."), env: {...process.env, DATABASE_URL: database}, stdio: "pipe",
    });
    const service = new TeamService(client);
    assert.equal((await service.status()).initialized, false);
    const admin = await service.bootstrap(owner);
    await assert.rejects(() => service.bootstrap(editor), {status:409});
    await assert.rejects(() => service.login({...owner,password:"The wrong password here"}), {status:401});
    const project = await service.createProject(admin.token,{title:"Une équipe",notes:"Repérages au sud"});
    const invitation = await service.invite(admin.token,project.id,{email:editor.email,role:"EDITOR"});
    const member = await service.accept({...editor, code:invitation.code});
    await assert.rejects(() => service.accept({...editor,code:invitation.code}), {status:404});
    assert.equal((await service.status(member.token)).projects[0].role,"EDITOR");
    const updated = await service.editProject(member.token,project.id,{title:"Une équipe",notes:"Repérage effectué",revision:0});
    assert.equal(updated.revision,1);
    await assert.rejects(() => service.editProject(member.token,project.id,{title:"Une équipe",notes:"Édition périmée",revision:0}),{status:409});
    await assert.rejects(() => service.invite(member.token,project.id,{email:"else@example.org",role:"READER"}),{status:403});
    await service.removeMember(admin.token,project.id,member.user.id);
    assert.deepEqual((await service.status(member.token)).projects,[]);
    await assert.rejects(() => service.editProject(member.token,project.id,{title:"A",notes:"",revision:1}),{status:404});
    await service.logout(admin.token);
    assert.equal((await service.status(admin.token)).user,null);
  } finally {
    await client.$disconnect();
    await rm(dir,{recursive:true,force:true});
  }
});
