"use client";

import React, { createContext, useContext, useState } from "react";
import type { StorageMode } from "@/lib/db/repository";

export interface AppNotification {
  id: string;
  title: string;
  detail: string;
  severity: "info" | "warning" | "success";
  href?: string;
}

interface AppContextValue {
  financialYear: string;
  setFinancialYear: (fy: string) => void;
  accessMode: "editor" | "professor_readonly";
  setAccessMode: (mode: "editor" | "professor_readonly") => void;
  storageMode: StorageMode;
  notifications: AppNotification[];
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({
  children,
  initialFinancialYear,
  initialAccessMode,
  storageMode,
  notifications,
}: {
  children: React.ReactNode;
  initialFinancialYear: string;
  initialAccessMode: "editor" | "professor_readonly";
  storageMode: StorageMode;
  notifications: AppNotification[];
}) {
  const [financialYear, setFinancialYear] = useState(initialFinancialYear);
  const [accessMode, setAccessMode] = useState<"editor" | "professor_readonly">(
    initialAccessMode
  );

  return (
    <AppContext.Provider
      value={{
        financialYear,
        setFinancialYear,
        accessMode,
        setAccessMode,
        storageMode,
        notifications,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useAppContext must be used inside AppProvider");
  }
  return ctx;
}
