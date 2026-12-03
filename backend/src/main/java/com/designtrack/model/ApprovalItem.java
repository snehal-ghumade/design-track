package com.designtrack.model;

import jakarta.persistence.*;
import lombok.Data;
import java.math.BigDecimal;
import java.time.Instant;

@Data
@Entity
@Table(name = "approval_items")
public class ApprovalItem {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "room_id", nullable = false)
    private Long roomId;

    @Column(nullable = false)
    private String title;

    private String description;

    @Column(name = "image_url")
    private String imageUrl;

    @Column(name = "estimated_cost")
    private BigDecimal estimatedCost = BigDecimal.ZERO;

    @Column(nullable = false)
    private String status = "PENDING"; // PENDING, APPROVED, CHANGES_REQUESTED

    @Column(name = "client_comment")
    private String clientComment;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();
}
