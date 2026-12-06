import "@testing-library/jest-dom";
import { configure } from "@testing-library/react";

// Privzetih 1000 ms za findBy/waitFor je pod polno vzporedno obremenitvijo premalo (lazy strani, več zahtev).
configure({ asyncUtilTimeout: 5000 });
