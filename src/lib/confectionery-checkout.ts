export function validateConfectioneryCustomerContact(
  name: string,
  whatsapp: string,
): string | null {
  if (!name.trim()) return "Informe seu nome para finalizar o pedido.";

  const digits = whatsapp.replace(/\D/g, "");
  const nationalNumber =
    digits.startsWith("55") && (digits.length === 12 || digits.length === 13)
      ? digits.slice(2)
      : digits;

  if (nationalNumber.length !== 10 && nationalNumber.length !== 11) {
    return "Informe um WhatsApp válido com DDD.";
  }

  return null;
}
