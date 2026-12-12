-- Sledenje (#199): trace id zahteve, ki je odprla alarm, se shrani v vrstico outboxa, da ima
-- zapis pošiljanja e-pošte isti Correlation kot zahteva. NULL = ni znan (delavec ustvari novega).
ALTER TABLE notification ADD COLUMN trace_id varchar(64);
