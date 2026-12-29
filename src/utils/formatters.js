export function formatDate(isoOrDate) {
  if (!isoOrDate) return '—';
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatCurrency(amount) {
  const num = Number(amount) || 0;
  return `₹${num.toLocaleString('en-IN')}`;
}

export function buildVehicleVerifyUrl(vehicleNumber) {
  if (typeof window !== 'undefined' && window.location) {
    const url = new URL(window.location.href);
    url.search = '';
    url.searchParams.set('tab', 'verify');
    url.searchParams.set('vehicle', vehicleNumber);
    return url.toString();
  }
  return `https://shivamogga-auto.gov.in/verify?vehicle=${encodeURIComponent(
    vehicleNumber
  )}`;
}

export function isPermitExpired(driver) {
  if (!driver) return true;
  if (driver.permit_status === 'Expired' || driver.permit_status === 'Revoked') {
    return true;
  }
  if (driver.permit_valid_until) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const validUntil = new Date(driver.permit_valid_until);
    if (!Number.isNaN(validUntil.getTime()) && validUntil < today) {
      return true;
    }
  }
  return false;
}

export function calculatePrepaidFare(stand, distanceKm, isNight = false) {
  // PS-05 tariff: ₹40 per 1.5 km, with a 30% night surcharge.
  // Use the same fare rule for every prepaid stand; do not rely on demo stand rates.
  const km = Math.max(0.5, Number(distanceKm) || 1.5);
  const baseFare = 40;
  const baseKm = 1.5;
  const perKmRate = 40 / 1.5;
  const baseDistanceFare = Math.round((km / baseKm) * baseFare);
  const nightSurcharge = isNight ? Math.round(baseDistanceFare * 0.30) : 0;
  const total = baseDistanceFare + nightSurcharge;

  return {
    km,
    baseFare,
    baseKm,
    perKmRate,
    extraKm: Number(Math.max(0, km - baseKm).toFixed(1)),
    extraKmCharge: Math.max(0, baseDistanceFare - baseFare),
    baseDistanceFare,
    nightSurcharge,
    total,
  };
}
