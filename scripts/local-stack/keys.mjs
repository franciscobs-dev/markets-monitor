// Prints the anon and service_role JWTs for the local stack's fixed dev secret.
import crypto from "node:crypto";

const secret = process.argv[2];
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");

for (const role of ["anon", "service_role"]) {
  const body = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ role, iss: "local-stack", exp: 4102444800 })}`;
  const sig = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  console.log(`${role}=${body}.${sig}`);
}
