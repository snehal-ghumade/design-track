package com.designtrack.controller;

import com.designtrack.model.LedgerEntry;
import com.designtrack.repository.LedgerRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

@Slf4j
@RestController
@RequestMapping("/api/ledger")
@CrossOrigin(origins = "*")
@RequiredArgsConstructor
public class LedgerController {

    private final LedgerRepository ledgerRepo;

    @GetMapping
    public List<LedgerEntry> list(@RequestParam Long userId) {
        return ledgerRepo.findByUserIdOrderByCreatedAtDesc(userId);
    }

    @PostMapping
    public LedgerEntry create(@RequestBody LedgerEntry entry) {
        LedgerEntry saved = ledgerRepo.save(entry);
        log.info("Created ledger entry id={} person={} amount={}", saved.getId(), saved.getPersonName(), saved.getAmount());
        return saved;
    }

    @PostMapping("/import")
    public List<LedgerEntry> importBulk(@RequestBody List<LedgerEntry> entries) {
        List<LedgerEntry> saved = ledgerRepo.saveAll(entries);
        log.info("Imported {} ledger entries", saved.size());
        return saved;
    }

    @PatchMapping("/{id}/repay")
    public ResponseEntity<LedgerEntry> repay(@PathVariable Long id, @RequestBody Map<String, BigDecimal> body) {
        BigDecimal payment = body.getOrDefault("amount", BigDecimal.ZERO);
        return ledgerRepo.findById(id).map(entry -> {
            entry.setPaidAmount(entry.getPaidAmount().add(payment));
            LedgerEntry saved = ledgerRepo.save(entry);
            log.info("Logged repayment id={} payment={}", id, payment);
            return ResponseEntity.ok(saved);
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        ledgerRepo.deleteById(id);
        return ResponseEntity.noContent().build();
    }
}
