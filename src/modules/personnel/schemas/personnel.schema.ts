import { z } from "zod";

export const personnelSchema = z.object({
  firstName: z.string().min(2, "Ad gerekli"),
  lastName: z.string().min(2, "Soyad gerekli"),
  phone: z.string().min(10, "Geçerli bir telefon girin"),
  position: z.string().min(2, "Görev gerekli"),
  teamId: z.string().nullable(),
  isTeamLeader: z.boolean(),
  hireDate: z.string().min(1, "İşe giriş tarihi gerekli"),
  isActive: z.boolean(),
  annualLeaveEntitlement: z.coerce.number().min(0),
  leaveUsed: z.coerce.number().min(0),
  note: z.string().nullable(),
});

export type PersonnelFormValues = z.infer<typeof personnelSchema>;

export const emptyPersonnelValues: PersonnelFormValues = {
  firstName: "",
  lastName: "",
  phone: "",
  position: "",
  teamId: null,
  isTeamLeader: false,
  hireDate: new Date().toISOString().slice(0, 10),
  isActive: true,
  annualLeaveEntitlement: 14,
  leaveUsed: 0,
  note: null,
};
