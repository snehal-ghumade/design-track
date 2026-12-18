package com.designtrack.model;

import jakarta.persistence.*;
import lombok.Data;
import java.math.BigDecimal;
import java.time.Instant;

@Data
@Entity
@Table(name = "group_expenses")
public class GroupExpense {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "group_id", nullable = false)
    private Long groupId;

    @Column(nullable = false)
    private String description;

    @Column(nullable = false)
    private BigDecimal amount = BigDecimal.ZERO;

    @Column(name = "paid_by", nullable = false)
    private String paidBy;

    @Column(name = "split_type", nullable = false)
    private String splitType = "EQUAL"; // EQUAL, EXACT, PERCENT, SHARES, SETTLEMENT

    private String category = "General";

    @Column(name = "expense_date")
    private String expenseDate;

    private String recurring = "NONE"; // NONE, WEEKLY, MONTHLY

    @Column(name = "shares_json", length = 2000)
    private String sharesJson; // e.g. {"Rahul":500,"Priya":500}

    @Column(name = "is_settlement", nullable = false)
    private Boolean isSettlement = false;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();
}
