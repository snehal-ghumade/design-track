package com.designtrack.model;

import jakarta.persistence.*;
import lombok.Data;
import java.math.BigDecimal;

@Data
@Entity
@Table(name = "milestones")
public class Milestone {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "project_id", nullable = false)
    private Long projectId;

    @Column(nullable = false)
    private String title;

    @Column(name = "stage_status", nullable = false)
    private String stageStatus = "TODO"; // TODO, IN_PROGRESS, DONE

    @Column(name = "payment_amount")
    private BigDecimal paymentAmount = BigDecimal.ZERO;

    @Column(name = "is_paid", nullable = false)
    private Boolean isPaid = false;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder = 0;
}
