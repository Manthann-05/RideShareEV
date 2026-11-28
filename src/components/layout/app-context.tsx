"use client";

import React, { createContext, useContext } from "react";
import type { StorageMode } from "@/lib/db/repository";
import { FINANCIAL_YEAR } from "@/lib/financial-year";

export interface AppNotification {
  id: string;
  title: string;
  detail: string;
  severity: "info" | "warning" | "success";
  href?: string;
}

interface AppContextValue {
  financialYear: string;
  storageMode: StorageMode;
  notifications: AppNotification[];
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({
  children,
  storageMode,
  notifications,
}: {
  children: React.ReactNode;
  storageMode: StorageMode;
  notifications: AppNotification[];
}) {
  return (
    <AppContext.Provider
      value={{
        financialYear: FINANCIAL_YEAR,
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
