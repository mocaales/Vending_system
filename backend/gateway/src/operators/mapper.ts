export const toOperatorOut = (op: {
  id: string;
  email: string;
  name: string;
  status: string;
  role: string;
  created_at: Date | string;
  deactivated_at: Date | string | null;
}) => ({
  id: op.id,
  email: op.email,
  name: op.name,
  status: op.status,
  role: op.role,
  createdAt: new Date(op.created_at).toISOString(),
  ...(op.deactivated_at ? { deactivatedAt: new Date(op.deactivated_at).toISOString() } : {}),
});
