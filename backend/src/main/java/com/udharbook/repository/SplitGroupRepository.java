package com.UdharBook.repository;

import com.UdharBook.model.SplitGroup;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface SplitGroupRepository extends JpaRepository<SplitGroup, Long> {
    List<SplitGroup> findByUserIdOrderByCreatedAtDesc(Long userId);
}
