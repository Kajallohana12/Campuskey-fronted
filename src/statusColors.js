/**
 * Shared student identity status color map used across the Dashboard
 * lifecycle bar, step dots, and StudentsPage status badges so colors match
 * everywhere with accessible WCAG AA+ text contrast.
 */
export const STATUS_COLORS = {
  Imported: {
    bar: '#64748B',
    bg: '#F1F5F9',
    color: '#334155',
    border: '#CBD5E1',
    label: 'Imported',
    hint: 'Awaiting first login',
  },
  Activated: {
    bar: '#1D5FE0',
    bg: '#EDF3FE',
    color: '#1749B8',
    border: '#BFDBFE',
    label: 'Activated',
    hint: 'Password changed, no face yet',
  },
  FaceRegistered: {
    bar: '#0D9488',
    bg: '#E6F7F5',
    color: '#0F5C55',
    border: '#99E2D8',
    label: 'Face Registered',
    hint: 'Biometric profile enrolled',
  },
  CardIssuedFacePending: {
    bar: '#D97706',
    bg: '#FFF6E0',
    color: '#8A5A00',
    border: '#FDE68A',
    label: 'Card issued - face pending',
    hint: 'Active digital ID issued; face enrollment pending',
  },
  CardIssued: {
    bar: '#15803D',
    bg: '#E7F6EF',
    color: '#146C4E',
    border: '#BBF7D0',
    label: 'Card Issued',
    hint: 'Active digital ID issued',
  },
}

export function getStatusColor(statusKey) {
  return STATUS_COLORS[statusKey] ?? STATUS_COLORS.Imported
}
