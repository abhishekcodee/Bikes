export const USER_COLUMNS = `id, full_name, email, mobile, date_of_birth, address, city, state, pin_code, role,
  email_verified, mobile_verified, is_active, created_at, last_login_at`;

export function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    fullName: u.full_name,
    email: u.email,
    mobile: u.mobile,
    dateOfBirth: u.date_of_birth,
    address: u.address,
    city: u.city,
    state: u.state,
    pinCode: u.pin_code,
    role: u.role,
    emailVerified: u.email_verified,
    mobileVerified: u.mobile_verified,
    isActive: u.is_active,
    createdAt: u.created_at,
    lastLoginAt: u.last_login_at,
  };
}
