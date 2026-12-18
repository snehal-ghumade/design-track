package com.designtrack.controller;

import com.designtrack.model.GroupExpense;
import com.designtrack.model.SplitGroup;
import com.designtrack.repository.GroupExpenseRepository;
import com.designtrack.repository.SplitGroupRepository;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;

@Slf4j
@RestController
@RequestMapping("/api/groups")
@CrossOrigin(origins = "*")
@RequiredArgsConstructor
public class GroupController {

    private final SplitGroupRepository groupRepo;
    private final GroupExpenseRepository expenseRepo;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @GetMapping
    public List<SplitGroup> listGroups(@RequestParam Long userId) {
        return groupRepo.findByUserIdOrderByCreatedAtDesc(userId);
    }

    @PostMapping
    public SplitGroup createGroup(@RequestBody SplitGroup group) {
        SplitGroup saved = groupRepo.save(group);
        log.info("Created split group id={} name={}", saved.getId(), saved.getName());
        return saved;
    }

    @PostMapping("/{groupId}/expenses")
    public GroupExpense addExpense(@PathVariable Long groupId, @RequestBody GroupExpense expense) {
        expense.setGroupId(groupId);
        GroupExpense saved = expenseRepo.save(expense);
        log.info("Added group expense id={} groupId={} amount={}", saved.getId(), groupId, saved.getAmount());
        return saved;
    }

    @PutMapping("/expenses/{expenseId}")
    public ResponseEntity<GroupExpense> updateExpense(
            @PathVariable Long expenseId,
            @RequestBody GroupExpense updated) {
        return expenseRepo.findById(expenseId).map(existing -> {
            existing.setDescription(updated.getDescription());
            existing.setAmount(updated.getAmount());
            existing.setPaidBy(updated.getPaidBy());
            existing.setSplitType(updated.getSplitType());
            existing.setSharesJson(updated.getSharesJson());
            existing.setCategory(updated.getCategory());
            existing.setExpenseDate(updated.getExpenseDate());
            existing.setRecurring(updated.getRecurring());
            return ResponseEntity.ok(expenseRepo.save(existing));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PatchMapping("/{groupId}/members")
    public ResponseEntity<SplitGroup> updateMembers(
            @PathVariable Long groupId,
            @RequestBody Map<String, String> body) {
        return groupRepo.findById(groupId).map(g -> {
            g.setMembersCsv(body.getOrDefault("membersCsv", g.getMembersCsv()));
            return ResponseEntity.ok(groupRepo.save(g));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/expenses/{expenseId}")
    public ResponseEntity<Void> deleteExpense(@PathVariable Long expenseId) {
        expenseRepo.deleteById(expenseId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{groupId}/summary")
    public ResponseEntity<Map<String, Object>> getSummary(@PathVariable Long groupId) {
        return groupRepo.findById(groupId).map(group -> {
            List<String> members = Arrays.stream(group.getMembersCsv().split(","))
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .toList();
            List<GroupExpense> expenses = expenseRepo.findByGroupIdOrderByCreatedAtDesc(groupId);

            Map<String, BigDecimal> net = new LinkedHashMap<>();
            for (String m : members) net.put(m, BigDecimal.ZERO);

            for (GroupExpense exp : expenses) {
                net.putIfAbsent(exp.getPaidBy(), BigDecimal.ZERO);
                net.put(exp.getPaidBy(), net.get(exp.getPaidBy()).add(exp.getAmount()));

                Map<String, BigDecimal> shares = parseShares(exp.getSharesJson(), members, exp.getAmount());
                for (Map.Entry<String, BigDecimal> entry : shares.entrySet()) {
                    net.putIfAbsent(entry.getKey(), BigDecimal.ZERO);
                    net.put(entry.getKey(), net.get(entry.getKey()).subtract(entry.getValue()));
                }
            }

            List<Map<String, Object>> simplified = simplifyDebts(net);

            Map<String, Object> result = new LinkedHashMap<>();
            result.put("group", group);
            result.put("members", members);
            result.put("expenses", expenses);
            result.put("netBalances", net);
            result.put("simplifiedDebts", simplified);
            return ResponseEntity.ok(result);
        }).orElse(ResponseEntity.notFound().build());
    }

    private Map<String, BigDecimal> parseShares(String sharesJson, List<String> members, BigDecimal total) {
        Map<String, BigDecimal> shares = new LinkedHashMap<>();
        if (sharesJson != null && !sharesJson.isBlank()) {
            try {
                Map<String, BigDecimal> parsed = objectMapper.readValue(sharesJson, new TypeReference<>() {});
                for (Map.Entry<String, BigDecimal> e : parsed.entrySet()) {
                    shares.put(e.getKey(), e.getValue());
                }
                return shares;
            } catch (Exception ignored) {
            }
        }
        if (!members.isEmpty()) {
            BigDecimal each = total.divide(BigDecimal.valueOf(members.size()), 2, RoundingMode.HALF_UP);
            for (String m : members) shares.put(m, each);
        }
        return shares;
    }

    private List<Map<String, Object>> simplifyDebts(Map<String, BigDecimal> net) {
        List<Map.Entry<String, BigDecimal>> debtors = new ArrayList<>();
        List<Map.Entry<String, BigDecimal>> creditors = new ArrayList<>();

        for (Map.Entry<String, BigDecimal> e : net.entrySet()) {
            BigDecimal val = e.getValue().setScale(2, RoundingMode.HALF_UP);
            if (val.compareTo(BigDecimal.valueOf(-0.01)) < 0) {
                debtors.add(new AbstractMap.SimpleEntry<>(e.getKey(), val.abs()));
            } else if (val.compareTo(BigDecimal.valueOf(0.01)) > 0) {
                creditors.add(new AbstractMap.SimpleEntry<>(e.getKey(), val));
            }
        }

        debtors.sort((a, b) -> b.getValue().compareTo(a.getValue()));
        creditors.sort((a, b) -> b.getValue().compareTo(a.getValue()));

        List<Map<String, Object>> transfers = new ArrayList<>();
        int i = 0, j = 0;
        while (i < debtors.size() && j < creditors.size()) {
            Map.Entry<String, BigDecimal> d = debtors.get(i);
            Map.Entry<String, BigDecimal> c = creditors.get(j);
            BigDecimal amt = d.getValue().min(c.getValue()).setScale(2, RoundingMode.HALF_UP);

            if (amt.compareTo(BigDecimal.ZERO) > 0) {
                Map<String, Object> t = new LinkedHashMap<>();
                t.put("from", d.getKey());
                t.put("to", c.getKey());
                t.put("amount", amt);
                transfers.add(t);
            }

            d.setValue(d.getValue().subtract(amt));
            c.setValue(c.getValue().subtract(amt));
            if (d.getValue().compareTo(BigDecimal.valueOf(0.01)) <= 0) i++;
            if (c.getValue().compareTo(BigDecimal.valueOf(0.01)) <= 0) j++;
        }
        return transfers;
    }
}
