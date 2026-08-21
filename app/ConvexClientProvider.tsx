"use client";

import { ReactNode, useMemo } from "react";
import { ConvexProvider, ConvexReactClient } from "convex/react";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  const client = useMemo(() => {
    return new ConvexReactClient(
      convexUrl || "https://placeholder-alur.convex.cloud",
    );
  }, []);

  return <ConvexProvider client={client}>{children}</ConvexProvider>;
}
