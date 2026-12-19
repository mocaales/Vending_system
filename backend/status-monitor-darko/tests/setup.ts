// Nastavi obvezne env vrednosti, preden se v testih uvozi moduli.
// Testcontainers vsakemu testu zamenja DATABASE_URL.
process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/test";
process.env.HEARTBEAT_API_KEY = "test-key-at-least-20-chars-long-xx";
