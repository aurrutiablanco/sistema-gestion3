import { Suspense } from "react";
import { getSession, puede } from "@/lib/session";
import { PestanasUsuarios } from "@/components/pestanas-usuarios";

export default function UsuariosLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={null}>
        <Pestanas />
      </Suspense>
      {children}
    </>
  );
}

// Las pestañas solo se muestran a quien puede gestionar usuarios
async function Pestanas() {
  const session = await getSession();
  if (!puede(session?.user.role, "user", "list")) return null;
  return <PestanasUsuarios />;
}
