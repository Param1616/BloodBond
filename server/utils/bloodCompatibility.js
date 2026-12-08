/**
 * Medically accurate RBC blood group compatibility mapping.
 * Key = recipient blood group, Value = compatible donor blood groups.
 *
 * IMPORTANT: Blood group compatibility is NOT medical eligibility.
 * Actual donation requires medical screening at a verified blood bank/hospital.
 */
export const VALID_BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const RECIPIENT_COMPATIBLE_DONORS = {
    'A+': ['A+', 'A-', 'O+', 'O-'],
    'A-': ['A-', 'O-'],
    'B+': ['B+', 'B-', 'O+', 'O-'],
    'B-': ['B-', 'O-'],
    'AB+': ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
    'AB-': ['A-', 'B-', 'AB-', 'O-'],
    'O+': ['O+', 'O-'],
    'O-': ['O-']
};

export function normalizeBloodGroup(bg) {
    if (!bg) return '';
    // Handle unencoded '+' in URL query strings which Express decodes as a space
    const trimmed = String(bg).trim().toUpperCase();
    if (/^(A|B|AB|O)$/.test(trimmed) && String(bg).endsWith(' ')) {
        return `${trimmed}+`;
    }
    return trimmed;
}

export function isValidBloodGroup(bg) {
    return VALID_BLOOD_GROUPS.includes(bg);
}

export function getCompatibleDonorGroups(recipientBloodGroup) {
    return RECIPIENT_COMPATIBLE_DONORS[recipientBloodGroup] || [];
}

export function isDonorCompatible(recipientBloodGroup, donorBloodGroup) {
    const allowed = RECIPIENT_COMPATIBLE_DONORS[recipientBloodGroup];
    if (!allowed) return false;
    return allowed.includes(donorBloodGroup);
}

/**
 * Given a donor's blood group, return which recipient blood groups they can donate RBCs to.
 */
export function getCompatibleRecipientGroups(donorBloodGroup) {
    return VALID_BLOOD_GROUPS.filter(recipient =>
        RECIPIENT_COMPATIBLE_DONORS[recipient].includes(donorBloodGroup)
    );
}
