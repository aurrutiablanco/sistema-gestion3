import { config } from "dotenv";
config({ path: ".env.local" });

async function main() {
  // Se importa después de cargar .env.local para que tome las credenciales
  const { auth } = await import("@/lib/auth");

  const [usuario, clave, ...partesNombre] = process.argv.slice(2);
  const nombre = partesNombre.join(" ");

  if (!usuario || !clave || !nombre) {
    console.log('Uso: npm run seed:admin -- usuario contraseña "Nombre Apellido"');
    process.exit(1);
  }
  if (clave.length < 8) {
    console.log("La contraseña debe tener al menos 8 caracteres.");
    process.exit(1);
  }

  const username = usuario.toLowerCase();

  await auth.api.createUser({
    body: {
      email: `${username}@sistema.local`, // correo interno, no se usa para entrar
      password: clave,
      name: nombre,
      role: "administrador",
      data: { username, displayUsername: usuario },
    },
  });

  console.log(`Administrador "${username}" creado correctamente.`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("No se pudo crear el administrador:", e?.body?.message ?? e?.message ?? e);
    process.exit(1);
  });
