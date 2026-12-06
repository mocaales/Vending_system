import "@testing-library/jest-dom";
import { configure } from "@testing-library/react";
import { resetProductNames } from "./api/useProductNames";

// Privzetih 1000 ms za findBy/waitFor je pod polno vzporedno obremenitvijo premalo (lazy strani, več zahtev).
configure({ asyncUtilTimeout: 5000 });

// Imena izdelkov so v predpomnilniku modula; vsak test začne s praznim.
beforeEach(() => resetProductNames());
