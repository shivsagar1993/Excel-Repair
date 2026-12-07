export interface AuthUser {
  id: string;
  name: string;
  email: string;
  loginCount: number;
  lastLoginAt: string | null;
  createdAt: string;
}
