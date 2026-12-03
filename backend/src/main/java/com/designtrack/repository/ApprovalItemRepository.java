package com.designtrack.repository;

import com.designtrack.model.ApprovalItem;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ApprovalItemRepository extends JpaRepository<ApprovalItem, Long> {
    List<ApprovalItem> findByRoomIdOrderByIdAsc(Long roomId);
}
