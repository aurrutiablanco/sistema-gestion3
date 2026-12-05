import { Suspense } from "react";
import { getSession, puede } from "@/lib/session";
import { PestanasInventario } from "@/components/pestanas-inventario";

export default function InventarioLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Suspense fallback={null}>
        <Pestanas />
      </Suspense>
      {children}
    </>
  );
}

async function Pestanas() {
  const session = await getSession();
  if (!puede(session?.user.role, "inventario", "ver")) return null;
  return <PestanasInventario />;
}
