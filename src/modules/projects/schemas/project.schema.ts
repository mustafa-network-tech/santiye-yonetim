import { z } from "zod";

export const projectSchema = z.object({
  projectCode: z.string().min(2, "Proje ID gerekli"),
  projectName: z.string().min(3, "Proje adı en az 3 karakter olmalı"),
  location: z.string().min(2, "Mevki gerekli"),
  category: z.enum(["BF", "GF", "BGFD", "Kurumsal", "Diger"]),
  projectType: z.string().min(2, "Proje tipi gerekli"),
  status: z.enum([
    "waiting", "in_progress", "excavation_permit_pending", "priority", "delayed", "completed",
  ]),
  priority: z.enum(["low", "normal", "high", "urgent"]),
  teamId: z.string().nullable(),
  teamLeader: z.string().nullable(),
  startDate: z.string().nullable(),
  targetDate: z.string().nullable(),
  completedDate: z.string().nullable(),
  notes: z.string().nullable(),
  hasEk: z.boolean(),
  hasObk: z.boolean(),
  obkPulled: z.boolean(),
  cablePulled: z.boolean(),
  hasExcavation: z.boolean(),
  excavationDone: z.boolean(),
});

export type ProjectFormValues = z.infer<typeof projectSchema>;

export const emptyProjectValues: ProjectFormValues = {
  projectCode: "",
  projectName: "",
  location: "",
  category: "BF",
  projectType: "",
  status: "waiting",
  priority: "normal",
  teamId: null,
  teamLeader: null,
  startDate: null,
  targetDate: null,
  completedDate: null,
  notes: null,
  hasEk: false,
  hasObk: false,
  obkPulled: false,
  cablePulled: false,
  hasExcavation: false,
  excavationDone: false,
};
