export const getAuthErrorMessage = (code: string) => {
  if (code === "TOKEN_EXPIRED") return "Seja je potekla. Prijavite se znova.";
  if (code === "TOKEN_INVALID") return "Prijava ni več veljavna. Prijavite se znova.";
  return "Niste prijavljeni. Prijavite se.";
};
