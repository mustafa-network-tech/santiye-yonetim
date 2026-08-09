import { Badge } from "@/components/ui/badge";
import {
  ProjectStatus, PROJECT_STATUS_LABELS,
  ProjectPriority, PROJECT_PRIORITY_LABELS,
  AssignmentStatus, ASSIGNMENT_STATUS_LABELS,
} from "@/types/domain";

const PROJECT_STATUS_VARIANT: Record<ProjectStatus, "default" | "secondary" | "destructive" | "outline" | "success" | "warning"> = {
  waiting: "secondary",
  in_progress: "default",
  excavation_permit_pending: "warning",
  priority: "warning",
  delayed: "destructive",
  completed: "success",
};

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return <Badge variant={PROJECT_STATUS_VARIANT[status]}>{PROJECT_STATUS_LABELS[status]}</Badge>;
}

const PRIORITY_VARIANT: Record<ProjectPriority, "default" | "secondary" | "destructive" | "outline" | "success" | "warning"> = {
  low: "outline",
  normal: "secondary",
  high: "warning",
  urgent: "destructive",
};

export function ProjectPriorityBadge({ priority }: { priority: ProjectPriority }) {
  return <Badge variant={PRIORITY_VARIANT[priority]}>{PROJECT_PRIORITY_LABELS[priority]}</Badge>;
}

const ASSIGNMENT_VARIANT: Record<AssignmentStatus, "default" | "secondary" | "destructive" | "outline" | "success" | "warning"> = {
  assigned: "default",
  returned: "success",
  lost: "destructive",
  damaged: "warning",
};

export function AssignmentStatusBadge({ status }: { status: AssignmentStatus }) {
  return <Badge variant={ASSIGNMENT_VARIANT[status]}>{ASSIGNMENT_STATUS_LABELS[status]}</Badge>;
}
