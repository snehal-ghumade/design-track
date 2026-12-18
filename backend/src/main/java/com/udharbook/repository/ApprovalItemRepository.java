package com.UdharBook.repository;

import com.UdharBook.model.ApprovalItem;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ApprovalItemRepository extends JpaRepository<ApprovalItem, Long> {
    List<ApprovalItem> findByRoomIdOrderByIdAsc(Long roomId);
}
