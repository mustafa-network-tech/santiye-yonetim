"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, LogOut, User as UserIcon, ChevronDown, Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sidebar } from "./sidebar";
import { useAuth } from "@/hooks/use-auth";
import { initials } from "@/lib/utils";
import { ROLE_LABELS } from "@/types/auth";
import { notesService } from "@/services/notes.service";

export function Header() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [dueCount, setDueCount] = useState(0);
  const { profile } = useAuth();

  useEffect(() => {
    if (!profile) return;
    notesService.listDueNotifications()
      .then((rows) => setDueCount(rows.length))
      .catch(() => setDueCount(0));
  }, [profile]);

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background px-4 shrink-0">
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          onClick={() => setDrawerOpen(true)}
          aria-label="Menüyü Aç"
        >
          <Menu className="h-5 w-5" />
        </Button>
      </div>

      <div className="flex items-center gap-2">
      {profile && (
        <Button asChild variant="ghost" size="icon" className="relative" aria-label="Vadesi gelen notlar">
          <Link href="/notlar">
            <Bell className="h-4 w-4" />
            {dueCount > 0 && <span className="absolute right-0.5 top-0.5 min-w-4 rounded-full bg-destructive px-1 text-[10px] leading-4 text-destructive-foreground">{dueCount > 99 ? "99+" : dueCount}</span>}
          </Link>
        </Button>
      )}
      {profile && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent transition-colors">
              <Avatar className="h-7 w-7">
                <AvatarFallback className="bg-primary/10 text-primary text-[11px]">
                  {initials(profile.firstName, profile.lastName)}
                </AvatarFallback>
              </Avatar>
              <div className="hidden sm:block text-left leading-tight">
                <p className="text-sm font-medium text-foreground">
                  {profile.firstName} {profile.lastName}
                </p>
                <p className="text-[11px] text-muted-foreground">{ROLE_LABELS[profile.role]}</p>
              </div>
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground hidden sm:block" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>
              {profile.firstName} {profile.lastName}
              <p className="text-xs font-normal text-muted-foreground mt-0.5">{profile.email}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/profilim" className="cursor-pointer">
                <UserIcon className="h-4 w-4 mr-2" /> Profilim
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/giris" className="cursor-pointer text-destructive focus:text-destructive">
                <LogOut className="h-4 w-4 mr-2" /> Çıkış Yap
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      </div>

      {/* Mobil drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setDrawerOpen(false)} />
          <div className="absolute left-0 top-0 h-full w-72 shadow-xl animate-in slide-in-from-left duration-200">
            <Sidebar onNavigate={() => setDrawerOpen(false)} />
          </div>
        </div>
      )}
    </header>
  );
}
