import { describe, expect, it } from 'vitest'
import { parseContractText } from './ContractImport'

const hybel = `LEIEKONTRAKT
1. Kontraktens parter
Utleier Ole Olsen Fødselsdato: 01.10.1983
Leietaker Hans Hansen Fødselsdato: 01.09.2001 Telefon: 90000000 E-post: hans.hansen@gmail.com
2. Eiendom Adresse Strandgata 19, 0152 OSLO Leil nr. H0201 Kommune OSLO Gnr. 207 Bnr. 60
3. Leieobjekt Boligtype Leilighet Leieobjekt 2 rom + kjøkken + bad
4. Leie Leie pr måned kr 12 500 Strøm og varme Leier har egen måler og må tegne eget abonnement
Betaling Leien betales forskuddsvis den 1. hver måned. Leietaker betaler leien via Hybel.
Husleiekonto 9820.28.19567 i OBOS-banken
5. Varighet Avtaletype Tidsbestemt avtale med gjensidig oppsigelsesrett
Startdato 01.01.2022 Sluttdato 01.01.2025 Oppsigelsestid 3 måneder
6. Sikkerhet Beløp kr 25 000 Type Depositum Bank OBOS-banken Betalingsfrist 01.12.2021`

describe('parseContractText', () => {
    it('reads every field from a Hybel contract', () => {
        expect(parseContractText(hybel)).toEqual({
            tenantName: 'Hans Hansen',
            tenantPhone: '90000000',
            tenantEmail: 'hans.hansen@gmail.com',
            startDate: '2022-01-01',
            endDate: '2025-01-01',
            rent: 12500,
            deposit: 25000,
            dueDay: 1,
        })
    })

    it('uses the tenant contact details, not the landlord', () => {
        const t = `Utleier Ole Olsen Telefon: 41111111 E-post: ole@x.no Leietaker Kari Nordmann Født 02.02.1999 Telefon: 92222222 E-post: kari@y.no`
        const r = parseContractText(t)
        expect(r.tenantName).toBe('Kari Nordmann')
        expect(r.tenantPhone).toBe('92222222')
        expect(r.tenantEmail).toBe('kari@y.no')
    })

    it('handles other templates and number formats', () => {
        const t = `Leietaker: Navn: Per Hansen Telefon: 900 00 000 Månedlig leie: kr 14.500,- Depositum tilsvarende tre måneders leie, kr 43 500
      Leieforholdet starter den 1.6.2024. Husleien betales forskuddsvis innen den 20. hver måned.`
        expect(parseContractText(t)).toEqual({
            tenantName: 'Per Hansen',
            tenantPhone: '900 00 000',
            startDate: '2024-06-01',
            rent: 14500,
            deposit: 43500,
            dueDay: 20,
        })
    })

    it('reads a real signed Hybel contract (BankID front page, "per måned", deposit guarantee)', () => {
        const signed = `Signers: Name This document package contains: - Front page (this page) - The original document(s)
      Method Date 2026-07-03 17:21 Leiekontrakt BankID OIDC Substantial Kari Nordmann Ola Utleier
      Utleier Ola Utleier Fødselsdato: Leietaker Kari Nordmann Fødselsnummer:Telefon: E-post: kari.nordmann@example.com
      Adresse Testveien 1, 1465 STRØMMEN Type Leilighet LEIEKONTRAKT 1. Kontraktens parter
      Leie per måned kr 23 000 Strøm og varme Leietaker har eget abonnement
      Betaling Leien betales forskuddsvis den 20. hver måned.
      Avtaletype Tidsbestemt avtale med gjensidig oppsigelsesrett Startdato 03.07.2026 Sluttdato 03.07.2027
      Beløp kr 46 000 Type Garanti Utsteder Tryg Forsikring Garantikostnad kr 6 900 Betalingsfrist 03.07.2026`
        expect(parseContractText(signed)).toEqual({
            tenantName: 'Kari Nordmann',
            tenantEmail: 'kari.nordmann@example.com',
            startDate: '2026-07-03',
            endDate: '2027-07-03',
            rent: 23000,
            deposit: 46000,
            dueDay: 20,
        })
    })

    it('reads the digital Husleiekontrakt form where values come before labels', () => {
        const form = [
            'Husleiekontrakt', 'Informasjon om utleier', 'Privat', 'Næringsdrivende', 'Utleiers fullmektig',
            '000000 00000', 'Fødselsnummer', 'Ola   Utleier', 'Fornavn /Etternavn', 'Utleierveien 1', 'Adresse',
            '41111111', 'Telefon', 'ola@utleier.no', 'E-post', 'Ja', 'Nei', 'Er det flere utleiere?',
            'Informasjon om leier', '41111111', 'Telefonnummer', 'Privat', 'Næringsdrivende', 'Leiers fullmektig',
            '000000 00000', 'Fødselsnummer', 'Kari   Nordmann', 'Fornavn   Etternavn', 'Leieveien 2', 'Adresse',
            'kari@example.com', 'E-post', '92222222', 'Telefonnummer', 'Ja', 'Nei', 'Er det flere leiere?',
            '000000 00000', 'Fødselsnummer', 'Per   Medleier', 'Fornavn   Etternavn', 'per@example.com', 'E-post',
            '93333333', 'Telefonnummer', 'Ja', 'Nei', 'Er det flere leiere?',
            '12 500', 'Avtalt husleie pr måned er kr:',
            '5', 'Leien betales forskuddsvis hver måned innen denne datoen:',
            '0000.00.00000', 'Leien betales til dette kontonummeret:',
            'Tidsubestemt avtale', 'Tidsbestemt avtale', 'Leieforholdet løper til det blir sagt opp av en av partene og starter:',
            '05.06.2024', 'Dato   Klokkeslett',
            'Depositum', 'Garanti', '25 000   0000.00.00000', 'Depositum på kr:   Depositumskonto (kontonummer)',
        ].join(' \n')
        expect(parseContractText(form)).toEqual({
            tenantName: 'Kari Nordmann',
            tenantEmail: 'kari@example.com',
            tenantPhone: '92222222',
            rent: 12500,
            dueDay: 5,
            deposit: 25000,
            startDate: '2024-06-05',
        })
    })

    it('reads a prose contract: "Leietaker: Navn, født …", "tar til den", "opphører … den", "Månedlig leiesum"', () => {
        const text = `Kontrakt om utleie av bolig
        Sammendrag av hovedvilkår:   Avtalen gjelder leie av leilighet i Testveien 2, 5000 Bergen, fra 1.
        oktober 2026 til 30. september 2029. Månedlig leie er NOK 13 800,-, og avtalt depositum er NOK 27 600,- (2
        måneders leie).
        Utleier:   Per Utleier, født 01.01.1970, bosatt i Testveien 1. Telefon: +47 900 00 003. E-post: per@example.com.
        Leietaker:   Siri Test Hansen, født 02.02.2000, nåværende adresse Testgata 3,
        5000 Bergen. Telefon: +47 900 00 004. E-post: siri@example.com.
        Leieforholdet er tidsbestemt og tar til den   01.10.2026 . Avtalen opphører uten forutgående oppsigelse den
        30.09.2029   kl. 12:00 (3 års varighet, jf. husleieloven § 9-3).
        Månedlig leiesum:   NOK 13 800,- (tretten tusen åtte hundre kroner).
        Forfall og betalingsmåte:   Leien betales forskuddsvis innen den 5. hver måned.
        Før innflytting skal leietaker innbetale et depositum stort NOK 27 600,- (tilsvarende to måneders husleie).`
        expect(parseContractText(text)).toEqual({
            tenantName: 'Siri Test Hansen',
            tenantPhone: '+47 900 00 004',
            tenantEmail: 'siri@example.com',
            startDate: '2026-10-01',
            endDate: '2029-09-30',
            rent: 13800,
            deposit: 27600,
            dueDay: 5,
        })
    })

    it('returns nothing for text that is not a contract', () => {
        expect(parseContractText('Kvittering for kjøp av sofa, kr 4 999')).toEqual({})
    })
})